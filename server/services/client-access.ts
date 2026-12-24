// Client portal access (v0.3.0, OR-4): invitations with a fixed grant, grants to the whole account or to listed
// projects, and revocation that cuts the next request. Managing it needs the publish permission (admins by default).
import { and, asc, desc, eq, gt, inArray, isNull, not } from 'drizzle-orm'
import { getDb, type DbOrTx, type Tx } from '../database'
import { clientAccess, clientAccounts, clientProjectAccess, invitations, projects, session, user, workAreas } from '../database/schema'
import type { Actor } from './access/actor'
import { projectVisible } from './access/scope'
import { audit } from './audit'
import { fail, notFound } from './errors'
import { civilDay, inviteLink } from './invitations'
import { dropInvitationMail, enqueueMail } from './mail'
import { withDelivery } from './portal/deliveries'
import { newToken } from './tokens'

const DAY = 24 * 60 * 60 * 1000

export interface GrantInput { allProjects: boolean, projectIds?: string[] }

function requirePublisher(actor: Actor) {
  if (actor.role === 'client' || !actor.canPublish) fail(403, 'forbidden')
}

async function requireClient(db: DbOrTx, clientId: string) {
  const [c] = await db.select({ id: clientAccounts.id, name: clientAccounts.name }).from(clientAccounts).where(eq(clientAccounts.id, clientId))
  return c ?? notFound()
}

/** Restricted grants list projects of this client, in business areas, that the granter can see. */
async function validProjects(db: DbOrTx, actor: Actor, clientId: string, grant: GrantInput) {
  if (grant.allProjects) return null
  const ids = [...new Set(grant.projectIds ?? [])]
  if (!ids.length) fail(400, 'projects_required')
  const ok = await db.select({ id: projects.id }).from(projects).innerJoin(workAreas, eq(workAreas.id, projects.areaId))
    .where(and(inArray(projects.id, ids), eq(projects.clientId, clientId), eq(workAreas.kind, 'business'), projectVisible(actor)))
  if (ok.length !== ids.length) fail(400, 'invalid_project')
  return ids
}

/** One invitation waiting per address: asking again replaces it, and the earlier link stops working (J6). */
async function replacePending(tx: Tx, actor: Actor, clientId: string, email: string) {
  // Two at once take turns on the client.
  await tx.select({ id: clientAccounts.id }).from(clientAccounts).where(eq(clientAccounts.id, clientId)).for('no key update')
  const gone = await tx.update(invitations).set({ revokedAt: new Date() })
    .where(and(eq(invitations.clientAccountId, clientId), eq(invitations.email, email), isNull(invitations.usedAt), isNull(invitations.revokedAt)))
    .returning({ id: invitations.id })
  await dropInvitationMail(tx, gone.map(i => i.id))
  for (const { id } of gone) await audit(tx, actor, 'invitation.revoke', 'invitation', id, { scope: 'client', clientId })
}

/** Invite a person of the client account. The grant is fixed now; the link is shown once (7 days, single use). */
export async function inviteClientUser(actor: Actor, clientId: string, input: GrantInput & { email?: string | null }) {
  requirePublisher(actor)
  const db = getDb()
  const client = await requireClient(db, clientId)
  const projectIds = await validProjects(db, actor, clientId, input)
  const { token, tokenHash } = newToken()
  const email = input.email?.trim().toLowerCase() || null
  return db.transaction(async (tx) => {
    if (email) await replacePending(tx, actor, clientId, email)
    const [inv] = await tx.insert(invitations).values({
      tokenHash, email, scope: 'client', role: 'client', clientAccountId: clientId, projectIds,
      expiresAt: new Date(Date.now() + 7 * DAY), createdBy: actor.userId,
    }).returning({ id: invitations.id, expiresAt: invitations.expiresAt })
    const emailed = email ? await enqueueMail(tx, 'clientInvite', email, { link: inviteLink(token), date: civilDay(inv!.expiresAt), client: client.name }, { invitationId: inv!.id }) : false
    await audit(tx, actor, 'invitation.create', 'invitation', inv!.id, { scope: 'client', clientId, allProjects: input.allProjects, projects: projectIds?.length ?? null, emailed })
    return { id: inv!.id, token, expiresAt: inv!.expiresAt, emailed }
  })
}

/** Called inside the acceptance transaction: creates the grant the invitation carried. */
export async function grantFromInvitation(tx: Tx, userId: string, inv: typeof invitations.$inferSelect) {
  await withDelivery(tx, inv.clientAccountId!, inv.projectIds, async () => {
    const [a] = await tx.insert(clientAccess).values({
      userId, clientAccountId: inv.clientAccountId!, allProjects: inv.projectIds == null, grantedBy: inv.createdBy!,
    }).returning({ id: clientAccess.id })
    if (inv.projectIds?.length) await tx.insert(clientProjectAccess).values(inv.projectIds.map(projectId => ({ clientAccessId: a!.id, projectId })))
    await audit(tx, userId, 'client_access.grant', 'user', userId, { clientId: inv.clientAccountId, invitationId: inv.id, allProjects: inv.projectIds == null })
  })
}

/** People with portal access to this client (active or revoked) and pending invitations. */
export async function listClientAccess(actor: Actor, clientId: string) {
  requirePublisher(actor)
  const db = getDb()
  await requireClient(db, clientId)
  const rows = await db.select({
    id: clientAccess.id, userId: clientAccess.userId, name: user.name, email: user.email, allProjects: clientAccess.allProjects,
    grantedAt: clientAccess.grantedAt, revokedAt: clientAccess.revokedAt,
  }).from(clientAccess).innerJoin(user, eq(user.id, clientAccess.userId))
    .where(eq(clientAccess.clientAccountId, clientId)).orderBy(asc(user.name))
  const granted = rows.length
    ? await db.select({ accessId: clientProjectAccess.clientAccessId, id: projects.id, name: projects.name }).from(clientProjectAccess)
      .innerJoin(projects, eq(projects.id, clientProjectAccess.projectId))
      .where(and(inArray(clientProjectAccess.clientAccessId, rows.map(r => r.id)), projectVisible(actor))).orderBy(asc(projects.name))
    : []
  const pending = await db.select({ id: invitations.id, email: invitations.email, projectIds: invitations.projectIds, expiresAt: invitations.expiresAt, createdAt: invitations.createdAt })
    .from(invitations)
    .where(and(eq(invitations.clientAccountId, clientId), isNull(invitations.usedAt), isNull(invitations.revokedAt), gt(invitations.expiresAt, new Date())))
    .orderBy(desc(invitations.createdAt))
  const visible = new Set((await db.select({ id: projects.id }).from(projects).where(and(eq(projects.clientId, clientId), projectVisible(actor)))).map(p => p.id))
  return {
    users: rows.map(({ id, ...r }) => ({ ...r, projects: granted.filter(g => g.accessId === id).map(({ id: pid, name }) => ({ id: pid, name })) })),
    invitations: pending.map(i => ({
      id: i.id, email: i.email, allProjects: i.projectIds == null, projectCount: i.projectIds?.length ?? null,
      projectIds: i.projectIds?.filter(p => visible.has(p)) ?? null, expiresAt: i.expiresAt, createdAt: i.createdAt,
    })),
  }
}

async function accessOf(db: DbOrTx, clientId: string, userId: string) {
  const [a] = await db.select().from(clientAccess).where(and(eq(clientAccess.userId, userId), eq(clientAccess.clientAccountId, clientId)))
  return a ?? notFound()
}

/**
 * The projects an access reaches today that the actor cannot see: what they cannot see they cannot take away either.
 * For «all projects» that is each one the client has now, never a later one.
 */
async function unseenGrants(tx: Tx, actor: Actor, access: typeof clientAccess.$inferSelect) {
  const listed = tx.select({ id: clientProjectAccess.projectId }).from(clientProjectAccess).where(eq(clientProjectAccess.clientAccessId, access.id))
  const reached = access.allProjects
    ? and(eq(projects.clientId, access.clientAccountId), eq(workAreas.kind, 'business'))
    : inArray(projects.id, listed)
  const rows = await tx.select({ id: projects.id }).from(projects).innerJoin(workAreas, eq(workAreas.id, projects.areaId))
    .where(and(reached, not(projectVisible(actor))))
  return rows.map(r => r.id)
}

/** Change the scope of a grant; also re-grants a revoked access. Audited. */
export async function setClientAccess(actor: Actor, clientId: string, userId: string, grant: GrantInput) {
  requirePublisher(actor)
  await getDb().transaction(async (tx) => {
    const a = await accessOf(tx, clientId, userId)
    const chosen = await validProjects(tx, actor, clientId, grant)
    const projectIds = chosen && [...chosen, ...(a.revokedAt ? [] : await unseenGrants(tx, actor, a))]
    await withDelivery(tx, clientId, projectIds, async () => {
      await tx.update(clientAccess).set({ allProjects: grant.allProjects, revokedAt: null, revokedBy: null, ...(a.revokedAt ? { grantedBy: actor.userId, grantedAt: new Date() } : {}), updatedAt: new Date() })
        .where(eq(clientAccess.id, a.id))
      await tx.delete(clientProjectAccess).where(eq(clientProjectAccess.clientAccessId, a.id))
      if (projectIds?.length) await tx.insert(clientProjectAccess).values(projectIds.map(projectId => ({ clientAccessId: a.id, projectId })))
      await audit(tx, actor, 'client_access.update', 'user', userId, { clientId, allProjects: grant.allProjects, projects: projectIds?.length ?? null, regranted: !!a.revokedAt })
    })
  })
  return { ok: true as const }
}

/** Revoke: keeps the account and its history, closes its sessions; the next request fails. */
export async function revokeClientAccess(actor: Actor, clientId: string, userId: string) {
  requirePublisher(actor)
  await getDb().transaction(async (tx) => {
    const a = await accessOf(tx, clientId, userId)
    if (a.revokedAt) return
    await tx.update(clientAccess).set({ revokedAt: new Date(), revokedBy: actor.userId, updatedAt: new Date() }).where(eq(clientAccess.id, a.id))
    await tx.delete(session).where(eq(session.userId, userId))
    await audit(tx, actor, 'client_access.revoke', 'user', userId, { clientId })
  })
  return { ok: true as const }
}

export async function revokeClientInvitation(actor: Actor, clientId: string, invitationId: string) {
  requirePublisher(actor)
  await getDb().transaction(async (tx) => {
    const rows = await tx.update(invitations).set({ revokedAt: new Date() })
      .where(and(eq(invitations.id, invitationId), eq(invitations.clientAccountId, clientId), isNull(invitations.usedAt), isNull(invitations.revokedAt)))
      .returning({ id: invitations.id })
    if (!rows.length) return
    await dropInvitationMail(tx, [invitationId])
    await audit(tx, actor, 'invitation.revoke', 'invitation', invitationId, { scope: 'client', clientId })
  })
  return { ok: true as const }
}

/** Portal: who I am and which client account I belong to. Only for client users with an active grant. */
export async function portalMe(actor: Actor) {
  if (actor.role !== 'client') fail(403, 'forbidden')
  const db = getDb()
  const [r] = await db.select({ name: user.name, email: user.email, clientId: clientAccounts.id, clientName: clientAccounts.name })
    .from(clientAccess).innerJoin(user, eq(user.id, clientAccess.userId)).innerJoin(clientAccounts, eq(clientAccounts.id, clientAccess.clientAccountId))
    .where(and(eq(clientAccess.userId, actor.userId), isNull(clientAccess.revokedAt)))
  if (!r) fail(401, 'unauthenticated')
  return { name: r!.name, email: r!.email, client: { id: r!.clientId, name: r!.clientName } }
}
