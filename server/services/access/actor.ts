import { randomBytes } from 'node:crypto'
import { and, eq, inArray, isNull, sql } from 'drizzle-orm'
import { getHeader, type H3Event } from 'h3'
import { getDb, type DbOrTx } from '../../database'
import { clientAccess, internalMemberships, user, workAreas } from '../../database/schema'
import { getAuth } from '../auth'
import { fail } from '../errors'
import { resolveToken, type TokenScope } from './tokens'

/** Internal people are `admin` or `member`; `client` users only reach the portal (v0.3.0). */
export type Role = 'admin' | 'member' | 'client'
export type InternalRole = 'admin' | 'member'
export type Kind = 'person' | 'agent'
export interface Actor {
  userId: string
  role: Role
  /** `agent` = service account (acces-api ticket 03): token-only, never admin, does not track time. */
  kind: Kind
  canViewFinance: boolean
  canPublish: boolean
  canEditOthersTime: boolean
  /** Accounting module (v0.26.0, accounting 14). Independent of `canViewFinance`. */
  canManageAccounting: boolean
  /** The browser session of this request (never set with an API token): what a push device belongs to (installable-app 06). */
  sessionId?: string
  /** Set when the request was authenticated with an API token instead of a browser session. */
  tokenId?: string
  scope?: TokenScope
  /** Set while a proposal runs (agents-actius 01): the approver acts on behalf of the agent that proposed it. */
  via?: { proposalId: string, proposedBy: string }
  /** OAuth access token (agents-actius 06): an assistant acting for this person. Outward actions become proposals. */
  oauth?: { grantId: string, clientName: string }
  /** Assistant chat turn (agent-chat, v0.21.0): the person's own assistant in one thread. Behaves like `oauth`. */
  assistant?: { threadId: string, via: 'api' | 'codex' }
  /** Set while an automation rule runs as its creator (automatitzacions 04): its changes emit no events (no chaining). */
  automation?: { ruleId: string }
}

// Proposal execution (agents-actius 01): each approved operation goes through its own /api/v1 route in-process, as
// the approver. The route sees a random one-use-per-proposal credential that only exists in this process while the
// proposal runs; an unknown or expired one is 401. It never reaches the browser, logs or the database.
const EXEC_HEADER = 'x-whitespring-execution'
const executions = new Map<string, { actor: Actor, expires: number }>()

export function grantExecution(actor: Actor, ttlMs = 5 * 60_000) {
  const nonce = randomBytes(32).toString('base64url')
  executions.set(nonce, { actor, expires: Date.now() + ttlMs })
  return { header: EXEC_HEADER, nonce, revoke: () => executions.delete(nonce) }
}

function takeExecution(nonce: string): Actor {
  const e = executions.get(nonce)
  if (!e || e.expires < Date.now()) {
    executions.delete(nonce)
    fail(401, 'unauthenticated')
  }
  return e!.actor
}

/** Every internal user has a membership row; people (never agents) have exactly one personal area. Idempotent. */
export async function ensureInternalProfile(db: DbOrTx, userId: string, role: InternalRole, kind: Kind = 'person') {
  const isAdmin = role === 'admin'
  await db.insert(internalMemberships)
    .values({ userId, canViewFinance: isAdmin, canPublish: isAdmin, canEditOthersTime: isAdmin, canManageAccounting: isAdmin })
    .onConflictDoNothing()
  if (kind === 'person') await db.insert(workAreas).values({ name: 'Personal', kind: 'personal', ownerUserId: userId }).onConflictDoNothing()
}

/** Canonical actor from the database. Never trusts role or flags sent by the browser. */
export async function loadActor(userId: string, db: DbOrTx = getDb()): Promise<Actor> {
  const [u] = await db.select({ role: user.role, banned: user.banned, kind: user.kind }).from(user).where(eq(user.id, userId))
  if (!u || u.banned) fail(401, 'unauthenticated')
  if (u.role === 'client') {
    // A client user exists only through an active grant: revoking it cuts the very next request.
    const [a] = await db.select({ id: clientAccess.id }).from(clientAccess).where(and(eq(clientAccess.userId, userId), isNull(clientAccess.revokedAt)))
    if (!a) fail(401, 'unauthenticated')
    return { userId, role: 'client', kind: 'person', canViewFinance: false, canPublish: false, canEditOthersTime: false, canManageAccounting: false }
  }
  if (u.role !== 'admin' && u.role !== 'member') fail(403, 'forbidden')
  const role = u.role as InternalRole
  const kind = u.kind as Kind
  let [m] = await db.select().from(internalMemberships).where(eq(internalMemberships.userId, userId))
  if (!m) {
    await ensureInternalProfile(db, userId, role, kind)
    ;[m] = await db.select().from(internalMemberships).where(eq(internalMemberships.userId, userId))
  }
  return { userId, role, kind, canViewFinance: m!.canViewFinance, canPublish: m!.canPublish, canEditOthersTime: m!.canEditOthersTime, canManageAccounting: m!.canManageAccounting }
}

/**
 * Actor for an `Authorization: Bearer` request: a live token and the owner's current permissions read from the database
 * (a token never holds more than its owner). Scope and session-only routes are checked per contract (authorize.ts).
 */
export async function actorFromBearer(authorization: string): Promise<Actor> {
  const t = await resolveToken(authorization.replace(/^bearer\s+/i, '').trim())
  const actor = await loadActor(t.userId).catch(() => fail(401, 'invalid_token'))
  return { ...actor, tokenId: t.tokenId, scope: t.scope, ...(t.oauth ? { oauth: t.oauth } : {}), ...(t.assistant ? { assistant: t.assistant } : {}) }
}

/**
 * An assistant acting for a person (OAuth client or the in-app assistant): it never approves proposals or reaches
 * person-only routes, and outward actions become proposals the person confirms.
 */
export const actsAsAssistant = (actor: Actor | undefined) => !!(actor?.oauth || actor?.assistant)

/** Agents and assistants never run outward actions themselves: a person approves what they propose. */
export const proposesOutward = (actor: Actor) => actor.kind === 'agent' || actsAsAssistant(actor)

export const hasBearer = (authorization: string | undefined): authorization is string => /^bearer\s/i.test(authorization ?? '')

/** Session cookie or API token. A Bearer header never falls back to the cookie. */
export async function requireActor(event: H3Event): Promise<Actor> {
  if (event.context.actor) return event.context.actor as Actor
  const authorization = getHeader(event, 'authorization')
  const execution = getHeader(event, EXEC_HEADER)
  let actor: Actor
  if (execution) {
    const approver = takeExecution(execution)
    // Permissions are read again from the database: losing one mid-proposal stops the next step.
    actor = { ...(await loadActor(approver.userId)), via: approver.via }
  }
  else if (hasBearer(authorization)) {
    actor = await actorFromBearer(authorization)
  }
  else {
    const session = await getAuth().api.getSession({ headers: event.headers })
    if (!session) fail(401, 'unauthenticated')
    actor = { ...(await loadActor(session!.user.id)), sessionId: session!.session.id }
    // Agents never hold browser sessions.
    if (actor.kind !== 'person') fail(401, 'unauthenticated')
  }
  event.context.actor = actor
  return actor
}

/**
 * The user must be an internal person (admin or member). Deactivated people are refused unless `allowInactive`
 * (e.g. correcting the past hours of someone who left). `personOnly` refuses agents: they never own projects, blocks
 * or time entries (acces-api ticket 03); they can be task assignees and area or project members.
 */
export async function requireInternalUser(db: DbOrTx, userId: string, opts: { allowInactive?: boolean, personOnly?: boolean } = {}) {
  const [u] = await db.select({ role: user.role, banned: user.banned, kind: user.kind }).from(user).where(eq(user.id, userId))
  if (!u || (u.role !== 'admin' && u.role !== 'member') || (u.banned && !opts.allowInactive)) fail(400, 'invalid_user')
  if (opts.personOnly && u!.kind !== 'person') fail(400, 'invalid_user')
}

/** People only: agents do not track time. */
export function requirePerson(actor: Actor) {
  if (actor.kind !== 'person') fail(403, 'agent_not_allowed')
}

/** Internal users only (people and agents): a client user gets 403. */
export function requireInternal(actor: Actor) {
  if (actor.role === 'client') fail(403, 'forbidden')
}

/** What people of the team do between themselves: neither clients nor company agents. */
export function requireTeamPerson(actor: Actor) {
  requireInternal(actor)
  requirePerson(actor)
}

/** SQL: the active people of the team (admins and members, not agents, not deactivated). */
export const activePeople = () => and(inArray(user.role, ['admin', 'member']), eq(user.kind, 'person'), sql`coalesce(${user.banned}, false) = false`)

/** The publish permission: what reaches the client is an explicit act of someone who holds it. */
export function requirePublisher(actor: Actor) {
  if (actor.role === 'client' || !actor.canPublish) fail(403, 'forbidden')
}

export function requireAdmin(actor: Actor) {
  if (actor.role !== 'admin') fail(403, 'forbidden')
}

export async function personalAreaId(db: DbOrTx, userId: string) {
  const [a] = await db.select({ id: workAreas.id }).from(workAreas).where(and(eq(workAreas.ownerUserId, userId), eq(workAreas.kind, 'personal')))
  return a?.id
}
