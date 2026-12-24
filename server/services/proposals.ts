// Agent proposals (v0.7.0, agents-actius 01). An agent cannot run an outward action (what the client sees, amounts):
// it proposes an ordered bundle of /api/v1 operations, and any person who could run them and sees what they touch
// approves (after editing the texts if needed), rejects or lets it expire (7 days). Approved operations run in order
// through their own HTTP routes as the approver on behalf of the agent; the first failure stops the run (no undo).
import { isOutward } from '../contracts/authorize'
import { and, desc, eq, inArray, lt, or, sql, type SQL } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, type DbOrTx } from '../database'
import {
  automationRules, clientAskAnswers, clientAsks, clientRequests, deliverableVersions, deliverables, internalMemberships, oauthGrants, projectLinks, projectUpdates, proposalEdits, proposals, projects, tasks, user,
  type ProposalOperation, type ProposalStatus,
} from '../database/schema'
import { ProposalEdit, ProposalInput, routes, type Contract } from '../contracts/routes'
import { actsAsAssistant, type Actor, loadActor, requireInternal } from './access/actor'
import { visibleProjectIds } from './access/scope'
import { audit } from './audit'
import { fail, notFound } from './errors'
import { onceByKey } from './idempotency'
import { notify, recipient } from './notifications'
import { requireVisibleProject } from './projects'
import { isSent } from './portal/sent'
import { bindReviewedRevisions } from './proposal-revisions'
import { emitEvent } from './automations/events'

export const PROPOSAL_TTL_DAYS = 7
/** Body fields a person may retouch before approving: free text, never ids, amounts, dates or states. */
const EDITABLE = new Set(['title', 'body', 'reason', 'description', 'clientObjective', 'note', 'comment'])
/** Families that are not proposable: the proposal machinery itself. */
const NOT_PROPOSABLE_TAGS = new Set(['Proposals'])

export type ProposalInput = z.infer<typeof ProposalInput>

type Permission = 'publish' | 'finance' | 'automation' | 'accounting'
// `automation` depends on the rule (admin, or owner of its project): checked per operation in `approvable`.
// `accounting` (v0.26.0): the accounting flag, never `canViewFinance`.
const hasPermission = (a: Actor, p: Permission) => (p === 'publish' ? a.canPublish : p === 'finance' ? a.canViewFinance : p === 'accounting' ? a.canManageAccounting : true)
const shapeOf = (s: z.ZodType | undefined) => (s && 'shape' in s ? (s as z.ZodObject).shape as Record<string, z.ZodType> : undefined)

function contractOf(name: string): Contract | undefined {
  return Object.hasOwn(routes, name) ? (routes as Record<string, Contract>)[name] : undefined
}

/** Proposable: an internal JSON write route a token may call, not admin-only. */
function proposable(c: Contract) {
  return c.auth === 'any' && (c.audience ?? 'internal') === 'internal' && c.method !== 'get' && !c.produces && c.multipart !== true && !c.adminOnly && !NOT_PROPOSABLE_TAGS.has(c.tag)
}

/** Validate one operation against its contract; returns what it requires. */
async function checkOperation(actor: Actor, op: ProposalOperation, step: number): Promise<{ contract: Contract, required: Permission[] }> {
  const c = contractOf(op.operation)
  if (!c || !proposable(c)) fail(400, 'operation_not_allowed', { step, operation: op.operation })
  const issues: { path: string, code: string }[] = []
  const check = (part: 'params' | 'query' | 'body', schema: z.ZodType | undefined, value: unknown) => {
    if (!schema) {
      if (value !== undefined && !(typeof value === 'object' && value && !Object.keys(value).length)) issues.push({ path: part, code: 'unexpected' })
      return
    }
    const r = schema.safeParse(value ?? (part === 'body' ? undefined : {}))
    if (!r.success) for (const i of r.error.issues.slice(0, 10)) issues.push({ path: [part, ...i.path].join('.'), code: i.code })
  }
  check('params', c!.params, op.params)
  check('query', c!.query, op.query)
  check('body', c!.body, op.body)
  if (issues.length) fail(400, 'operation_invalid', { step, issues })
  if (!(await isOutward(c!, actor, op.params, op.body))) return { contract: c!, required: [] }
  const also = c!.approvalAlso?.(op.body)
  return { contract: c!, required: [c!.approval!, ...(also ? [also] : [])] }
}

/** The project an operation touches, from its path (null for installation-wide routes such as cost rates). */
async function projectOf(db: DbOrTx, c: Contract, op: ProposalOperation): Promise<string | null | undefined> {
  const id = typeof op.params?.id === 'string' ? op.params.id : undefined
  const root = c.path.split('/')[1]
  if (root === 'automations') {
    // A new rule names its project in the body; an existing one has it (null for installation rules).
    if (!id) {
      const body = op.body as { scope?: string, projectId?: string } | undefined
      return body?.scope === 'project' && typeof body.projectId === 'string' ? body.projectId : null
    }
    const [r] = await db.select({ projectId: automationRules.projectId }).from(automationRules).where(eq(automationRules.id, id))
    return r ? r.projectId : undefined
  }
  if (!id) return null
  const one = async (q: Promise<{ projectId: string }[]>) => (await q)[0]?.projectId
  switch (root) {
    case 'projects': return id
    case 'updates': return one(db.select({ projectId: projectUpdates.projectId }).from(projectUpdates).where(eq(projectUpdates.id, id)))
    case 'deliverables': return one(db.select({ projectId: deliverables.projectId }).from(deliverables).where(eq(deliverables.id, id)))
    case 'deliverable-versions': return one(db.select({ projectId: deliverables.projectId }).from(deliverableVersions)
      .innerJoin(deliverables, eq(deliverables.id, deliverableVersions.deliverableId)).where(eq(deliverableVersions.id, id)))
    case 'requests': return one(db.select({ projectId: clientRequests.projectId }).from(clientRequests).where(eq(clientRequests.id, id)))
    case 'links': return one(db.select({ projectId: projectLinks.projectId }).from(projectLinks).where(eq(projectLinks.id, id)))
    case 'asks': return one(db.select({ projectId: clientAsks.projectId }).from(clientAsks).where(eq(clientAsks.id, id)))
    case 'ask-answers': return one(db.select({ projectId: clientAsks.projectId }).from(clientAskAnswers).innerJoin(clientAsks, eq(clientAsks.id, clientAskAnswers.askId)).where(and(eq(clientAskAnswers.id, id), isSent)))
    case 'tasks': return one(db.select({ projectId: tasks.projectId }).from(tasks).where(eq(tasks.id, id)))
    default: return null
  }
}

/** Every project an operation list touches, each checked visible to `actor` (a hidden one is `not_found` at that step). */
async function touchedProjects(db: DbOrTx, actor: Actor, ops: ProposalOperation[]) {
  const out: string[] = []
  for (const [step, op] of ops.entries()) {
    const pid = await projectOf(db, contractOf(op.operation)!, op)
    if (pid === undefined) fail(400, 'operation_invalid', { step, issues: [{ path: 'params.id', code: 'not_found' }] })
    if (pid === null) continue
    const visible = await requireVisibleProject(actor, pid!, db).then(() => true, () => false)
    if (!visible) fail(400, 'operation_invalid', { step, issues: [{ path: 'params.id', code: 'not_found' }] })
    if (!out.includes(pid!)) out.push(pid!)
  }
  return out
}


export async function createProposal(actor: Actor, input: ProposalInput, key?: string) {
  requireInternal(actor)
  const ops = input.operations.map(o => ({ operation: o.operation, ...(o.params ? { params: o.params } : {}), ...(o.query ? { query: o.query } : {}), ...(o.body !== undefined ? { body: o.body } : {}) }))
  const required = [...new Set((await Promise.all(ops.map((o, i) => checkOperation(actor, o, i)))).flatMap(r => r.required))].sort()
  const db = getDb()
  const touched = await touchedProjects(db, actor, ops)
  await bindReviewedRevisions(db, ops)
  const created = await onceByKey(actor.userId, key, 'proposals.create', async (tx) => {
    const [p] = await tx.insert(proposals).values({
      title: input.title, reason: input.reason, proposedBy: actor.userId, required, projectId: touched[0] ?? null, operations: ops,
      viaGrantId: actor.oauth?.grantId ?? null,
      viaAssistantThreadId: actor.assistant?.threadId ?? null,
      expiresAt: new Date(Date.now() + PROPOSAL_TTL_DAYS * 86_400_000),
    }).returning({ id: proposals.id })
    await audit(tx, actor, 'proposal.create', 'proposal', p!.id, { operations: ops.map(o => o.operation), required, projectIds: touched, ...(actor.oauth ? { client: actor.oauth.clientName } : {}) })
    return { id: p!.id }
  })
  await notifyProposalReceived(created.id).catch(() => undefined)
  return getProposal(actor, created.id)
}

/** Proposals the actor may see: its own, or those it could approve (has every permission and sees the project). */
function canSeeRow(actor: Actor): SQL {
  // Proposed by the actor, or by an agent the actor is the owner of (they are told how it ends).
  const own = or(eq(proposals.proposedBy, actor.userId),
    sql`exists (select 1 from ${user} where ${user.id} = ${proposals.proposedBy} and ${user.agentOwnerId} = ${actor.userId})`)!
  if (actor.kind !== 'person' || actor.role === 'client') return own
  const perms = [actor.canPublish ? 'publish' : null, actor.canViewFinance ? 'finance' : null, 'automation', actor.canManageAccounting ? 'accounting' : null].filter(Boolean) as string[]
  const permsOk = sql`${proposals.required} <@ ${sql.raw(`ARRAY[${perms.map(p => `'${p}'`).join(',')}]::text[]`)}`
  const projectOk = or(sql`${proposals.projectId} is null`, sql`${proposals.projectId} in (${visibleProjectIds(actor)})`)
  // Rules: admins, or the owner of the rule's project.
  const ruleOk = actor.role === 'admin' ? sql`true`
    : sql`(not ('automation' = any(${proposals.required})) or ${proposals.projectId} in (select ${projects.id} from ${projects} where ${projects.ownerId} = ${actor.userId}))`
  return or(own, and(permsOk, projectOk, ruleOk))!
}

/** Automation event when a proposal ends (approved, rejected, failed or expired), inside the transaction that ends it. */
async function emitResolved(db: DbOrTx, actor: Actor | null, ids: string[]) {
  if (!ids.length) return
  const rows = await db.select({ id: proposals.id, title: proposals.title, status: proposals.status, proposedBy: proposals.proposedBy, projectId: proposals.projectId })
    .from(proposals).where(inArray(proposals.id, ids))
  for (const r of rows) await emitEvent(db, actor, 'proposal.resolved', r.projectId, { proposalId: r.id, title: r.title, status: r.status, proposedBy: r.proposedBy })
}

/** Lazily close what is past due, so reads are right even when the scheduler is off. */
export async function expireProposals(now = new Date()) {
  const db = getDb()
  const expired = await db.transaction(async (tx) => {
    const rows = await tx.update(proposals).set({ status: 'expired', version: sql`${proposals.version} + 1`, updatedAt: now })
      .where(and(eq(proposals.status, 'pending'), lt(proposals.expiresAt, now))).returning({ id: proposals.id })
    await emitResolved(tx, null, rows.map(r => r.id))
    return rows
  })
  for (const p of expired) {
    await audit(db, null, 'proposal.expire', 'proposal', p.id)
    await notifyProposalResolved(p.id).catch(() => undefined)
  }
  // A run cut short (process restart) stays `executing`: after 10 minutes it is failed at the first unfinished step.
  const stuck = await db.select({ id: proposals.id, operations: proposals.operations }).from(proposals)
    .where(and(eq(proposals.status, 'executing'), lt(proposals.updatedAt, new Date(now.getTime() - 10 * 60_000))))
  for (const p of stuck) {
    const step = Math.max(0, p.operations.findIndex(o => !o.result))
    await db.transaction(async (tx) => {
      const done = await tx.update(proposals).set({ status: 'failed', failedStep: step, version: sql`${proposals.version} + 1`, updatedAt: now })
        .where(and(eq(proposals.id, p.id), eq(proposals.status, 'executing'))).returning({ id: proposals.id })
      await emitResolved(tx, null, done.map(r => r.id))
    })
    await audit(db, null, 'proposal.fail', 'proposal', p.id, { step, code: 'interrupted' })
  }
  return expired.length
}

export interface ProposalFilter { status?: ProposalStatus[], mine?: 'proposed' | 'to_approve', limit?: number }

function filterConds(actor: Actor, f: ProposalFilter) {
  const conds: SQL[] = [canSeeRow(actor)]
  if (f.status?.length) conds.push(inArray(proposals.status, f.status))
  if (f.mine === 'proposed') conds.push(eq(proposals.proposedBy, actor.userId))
  if (f.mine === 'to_approve') conds.push(or(sql`${proposals.proposedBy} <> ${actor.userId}`, sql`${proposals.viaGrantId} is not null`, sql`${proposals.viaAssistantThreadId} is not null`)!, eq(proposals.status, 'pending'))
  return conds
}

/** How many proposals wait for me to decide, whatever a list shows (Today's summary). */
export async function countProposalsToApprove(actor: Actor) {
  if (actor.role === 'client') return 0
  await expireProposals()
  const [r] = await getDb().select({ n: sql<number>`count(*)::int` }).from(proposals).where(and(...filterConds(actor, { mine: 'to_approve' })))
  return r?.n ?? 0
}

export async function listProposals(actor: Actor, f: ProposalFilter = {}) {
  requireInternal(actor)
  await expireProposals()
  const db = getDb()
  const conds = filterConds(actor, f)
  const proposer = sql<string>`(select ${user.name} from ${user} where ${user.id} = ${proposals.proposedBy})`
  const rows = await db.select({
    id: proposals.id, title: proposals.title, status: proposals.status, required: proposals.required, projectId: proposals.projectId,
    projectName: projects.name, proposedBy: proposals.proposedBy, proposedByName: proposer, operations: proposals.operations,
    expiresAt: proposals.expiresAt, decidedAt: proposals.decidedAt, createdAt: proposals.createdAt,
  }).from(proposals).leftJoin(projects, eq(projects.id, proposals.projectId))
    .where(and(...conds)).orderBy(desc(proposals.createdAt)).limit(f.limit ?? 100)
  return rows.map(({ operations, ...r }) => ({ ...r, steps: operations.length, operations: operations.map(o => o.operation) }))
}

async function loadRow(actor: Actor, id: string) {
  const [p] = await getDb().select().from(proposals).where(and(eq(proposals.id, id), canSeeRow(actor)))
  return p ?? notFound()
}

/**
 * Whether `actor` may approve, edit or reject: a person with every permission who sees the projects — never the
 * proposer, except a proposal their own assistant made through OAuth, which they confirm themselves (not via OAuth).
 */
async function approvable(actor: Actor, p: typeof proposals.$inferSelect) {
  if (actor.kind !== 'person' || actor.role === 'client' || actsAsAssistant(actor)) return false
  if (p.proposedBy === actor.userId && !p.viaGrantId && !p.viaAssistantThreadId) return false
  if (!(p.required as Permission[]).every(r => hasPermission(actor, r))) return false
  try {
    await touchedProjects(getDb(), actor, p.operations)
  }
  catch { return false }
  for (const op of p.operations) if (contractOf(op.operation)?.approval === 'automation' && !(await mayManageRuleOf(actor, op))) return false
  return true
}

/** Rules (automatitzacions, OR-6): only who could create that rule approves it, and becomes its creator. */
async function mayManageRuleOf(actor: Actor, op: ProposalOperation) {
  if (actor.role === 'admin') return true
  const db = getDb()
  const c = contractOf(op.operation)!
  const projectId = await projectOf(db, c, op)
  if (!projectId) return false // installation rules: admins only
  const [proj] = await db.select({ ownerId: projects.ownerId }).from(projects).where(eq(projects.id, projectId))
  return proj?.ownerId === actor.userId
}

export async function getProposal(actor: Actor, id: string) {
  requireInternal(actor)
  await expireProposals()
  const p = await loadRow(actor, id)
  const db = getDb()
  const names = new Map((await db.select({ id: user.id, name: user.name, kind: user.kind }).from(user)
    .where(inArray(user.id, [p.proposedBy, p.decidedBy].filter(Boolean) as string[]))).map(u => [u.id, u]))
  const edits = await db.select({ step: proposalEdits.step, field: proposalEdits.field, before: proposalEdits.before, after: proposalEdits.after, editedBy: proposalEdits.editedBy, editedByName: user.name, createdAt: proposalEdits.createdAt })
    .from(proposalEdits).innerJoin(user, eq(user.id, proposalEdits.editedBy)).where(eq(proposalEdits.proposalId, id)).orderBy(proposalEdits.createdAt)
  const [project] = p.projectId ? await db.select({ name: projects.name }).from(projects).where(eq(projects.id, p.projectId)) : []
  return {
    id: p.id, title: p.title, reason: p.reason, status: p.status, required: p.required, version: p.version,
    projectId: p.projectId, projectName: project?.name ?? null,
    proposedBy: p.proposedBy, proposedByName: names.get(p.proposedBy)?.name ?? '', proposedByKind: names.get(p.proposedBy)?.kind ?? 'person',
    viaClient: p.viaGrantId ? (await db.select({ name: oauthGrants.clientName }).from(oauthGrants).where(eq(oauthGrants.id, p.viaGrantId)))[0]?.name ?? null : p.viaAssistantThreadId ? 'assistant' : null,
    decidedBy: p.decidedBy, decidedByName: p.decidedBy ? names.get(p.decidedBy)?.name ?? null : null, decidedAt: p.decidedAt, decisionComment: p.decisionComment,
    failedStep: p.failedStep, expiresAt: p.expiresAt, createdAt: p.createdAt,
    canApprove: p.status === 'pending' && await approvable(actor, p),
    operations: await Promise.all(p.operations.map(async (o, step) => {
      const c = contractOf(o.operation)
      return {
        step, operation: o.operation, method: c?.method.toUpperCase() ?? '', path: c?.path ?? '', summary: c?.summary ?? '',
        outward: await isOutward(c, actor, o.params, o.body),
        params: o.params ?? null, query: o.query ?? null, body: o.body ?? null,
        editable: editableFields(c, o),
        result: o.result ?? null,
      }
    })),
    edits,
  }
}

function editableFields(c: Contract | undefined, o: ProposalOperation) {
  const shape = shapeOf(c?.body)
  if (!shape || !o.body || typeof o.body !== 'object') return []
  return Object.keys(shape).filter(k => EDITABLE.has(k) && typeof (o.body as Record<string, unknown>)[k] === 'string')
}

async function requireApprover(actor: Actor, p: typeof proposals.$inferSelect) {
  if (actor.kind !== 'person') fail(403, 'agent_not_allowed')
  if (actsAsAssistant(actor)) fail(403, 'assistant_not_allowed')
  if (p.status !== 'pending') fail(409, p.status === 'expired' ? 'expired' : 'not_pending')
  if (p.expiresAt < new Date()) fail(409, 'expired')
  if (!(await approvable(actor, p))) fail(403, 'forbidden')
}

/** Retouch the texts before approving; every change is kept (proposal_edits). */
export async function editProposal(actor: Actor, id: string, input: z.infer<typeof ProposalEdit>) {
  requireInternal(actor)
  const p = await loadRow(actor, id)
  await requireApprover(actor, p)
  const ops = structuredClone(p.operations)
  const changes: { step: number, field: string, before: string | null, after: string }[] = []
  for (const e of input.edits) {
    const op = ops[e.step]
    if (!op) fail(400, 'operation_not_allowed', { step: e.step })
    const c = contractOf(op!.operation)
    if (!editableFields(c, op!).includes(e.field)) fail(400, 'operation_not_allowed', { step: e.step, field: e.field })
    const body = op!.body as Record<string, unknown>
    changes.push({ step: e.step, field: e.field, before: (body[e.field] as string) ?? null, after: e.value })
    body[e.field] = e.value
    await checkOperation(actor, op!, e.step)
  }
  await getDb().transaction(async (tx) => {
    const [u] = await tx.update(proposals).set({ operations: ops, version: sql`${proposals.version} + 1`, updatedAt: new Date() })
      .where(and(eq(proposals.id, id), eq(proposals.version, input.version), eq(proposals.status, 'pending'))).returning({ id: proposals.id })
    if (!u) fail(409, 'stale')
    await tx.insert(proposalEdits).values(changes.map(c => ({ proposalId: id, editedBy: actor.userId, ...c })))
    await audit(tx, actor, 'proposal.edit', 'proposal', id, { fields: changes.map(c => `${c.step}.${c.field}`) })
  })
  return getProposal(actor, id)
}

export async function rejectProposal(actor: Actor, id: string, input: { version: number, comment: string }) {
  requireInternal(actor)
  const p = await loadRow(actor, id)
  await requireApprover(actor, p)
  await getDb().transaction(async (tx) => {
    const [u] = await tx.update(proposals).set({ status: 'rejected', decidedBy: actor.userId, decidedAt: new Date(), decisionComment: input.comment, version: sql`${proposals.version} + 1`, updatedAt: new Date() })
      .where(and(eq(proposals.id, id), eq(proposals.version, input.version), eq(proposals.status, 'pending'))).returning({ id: proposals.id })
    if (!u) fail(409, 'stale')
    await audit(tx, actor, 'proposal.reject', 'proposal', id)
    await emitResolved(tx, actor, [id])
  })
  await notifyProposalResolved(id).catch(() => undefined)
  return getProposal(actor, id)
}

/** Runs one operation through its HTTP route as `actor` (the approver, with `via`). */
export type Executor = (op: ProposalOperation, contract: Contract, ctx: { actor: Actor, idempotencyKey: string }) =>
  Promise<{ ok: true, response: unknown } | { ok: false, httpStatus: number, code: string }>

/**
 * Approve and run. The row is claimed (`pending` → `executing`, with `version`) so a double click or a concurrent
 * approval runs it once. Permissions are checked again for the approver before the first step; each step then goes
 * through its own route, which checks them once more. The first failure stops the run: earlier steps stay done.
 */
export async function approveProposal(actor: Actor, id: string, input: { version: number }, exec: Executor) {
  requireInternal(actor)
  const p = await loadRow(actor, id)
  await requireApprover(actor, p)
  const db = getDb()
  const [claimed] = await db.update(proposals).set({ status: 'executing', decidedBy: actor.userId, decidedAt: new Date(), version: sql`${proposals.version} + 1`, updatedAt: new Date() })
    .where(and(eq(proposals.id, id), eq(proposals.version, input.version), eq(proposals.status, 'pending'))).returning()
  if (!claimed) fail(409, 'stale')
  await audit(db, actor, 'proposal.approve', 'proposal', id, { proposedBy: p.proposedBy })

  const approver = { ...(await loadActor(actor.userId)), via: { proposalId: id, proposedBy: p.proposedBy } }
  const ops = structuredClone(claimed!.operations)
  let failedStep: number | null = null
  for (const [step, op] of ops.entries()) {
    if (failedStep !== null) { op.result = { status: 'skipped' }; continue }
    const contract = contractOf(op.operation)!
    const r = await exec(op, contract, { actor: approver, idempotencyKey: `proposal:${id}:${step}` })
      .catch(() => ({ ok: false as const, httpStatus: 500, code: 'error' }))
    op.result = r.ok ? { status: 'done', response: r.response } : { status: 'failed', httpStatus: r.httpStatus, code: r.code }
    if (!r.ok) failedStep = step
    await db.update(proposals).set({ operations: ops, updatedAt: new Date() }).where(eq(proposals.id, id))
  }
  await db.transaction(async (tx) => {
    await tx.update(proposals).set({
      status: failedStep === null ? 'approved' : 'failed', failedStep, operations: ops, version: sql`${proposals.version} + 1`, updatedAt: new Date(),
    }).where(eq(proposals.id, id))
    await emitResolved(tx, actor, [id])
  })
  if (failedStep !== null) {
    const f = ops[failedStep]!.result as { code: string }
    await audit(db, actor, 'proposal.fail', 'proposal', id, { step: failedStep, code: f.code })
  }
  await notifyProposalResolved(id).catch(() => undefined)
  return getProposal(actor, id)
}

/**
 * Who is told about a new proposal: the project owner if they could approve it, otherwise the admins who can (for an
 * accounting proposal, everyone with the accounting flag who can).
 */
export async function proposalApprovers(id: string): Promise<string[]> {
  const db = getDb()
  const [p] = await db.select().from(proposals).where(eq(proposals.id, id))
  if (!p) return []
  // An assistant's proposal goes back to the person it acts for.
  if (p.viaGrantId || p.viaAssistantThreadId) return [p.proposedBy]
  const can = async (userId: string) => {
    try { return await approvable(await loadActor(userId), p) }
    catch { return false }
  }
  if (p.projectId) {
    const [proj] = await db.select({ ownerId: projects.ownerId }).from(projects).where(eq(projects.id, p.projectId))
    if (proj?.ownerId && await can(proj.ownerId)) return [proj.ownerId]
  }
  // Accounting proposals (v0.26.0 OR-10) go to whoever holds the accounting flag, admin or not; the rest to the admins.
  const who = (p.required as Permission[]).includes('accounting')
    ? or(eq(user.role, 'admin'), eq(internalMemberships.canManageAccounting, true))
    : eq(user.role, 'admin')
  const candidates = await db.select({ id: user.id }).from(user).innerJoin(internalMemberships, eq(internalMemberships.userId, user.id))
    .where(and(who, eq(user.kind, 'person'), or(eq(user.banned, false), sql`${user.banned} is null`)))
  const out: string[] = []
  for (const a of candidates) if (await can(a.id)) out.push(a.id)
  return out
}

/** A new proposal: its title only, never the operations. */
export async function notifyProposalReceived(id: string) {
  const db = getDb()
  const [p] = await db.select({ title: proposals.title, proposedBy: proposals.proposedBy }).from(proposals).where(eq(proposals.id, id))
  if (!p) return
  for (const userId of await proposalApprovers(id)) {
    await notify(db, { userId, kind: 'proposal_received', title: p.title, resourceType: 'proposal', resourceId: id, path: `/proposals/${id}`, dedupeKey: `proposal:${id}`, actorId: p.proposedBy })
  }
}

/** Approved, rejected, failed or expired: the agent's owner (or the person who proposed it) learns how it ended. */
export async function notifyProposalResolved(id: string) {
  const db = getDb()
  const [p] = await db.select({ title: proposals.title, status: proposals.status, decidedBy: proposals.decidedBy, proposedBy: proposals.proposedBy, kind: user.kind, ownerId: user.agentOwnerId })
    .from(proposals).innerJoin(user, eq(user.id, proposals.proposedBy)).where(eq(proposals.id, id))
  if (!p) return
  const to = p.kind === 'agent' ? p.ownerId : p.proposedBy
  // Approved or rejected by the person it was for: nothing to tell. Expired or failed: they still learn it.
  if (!to || (to === p.decidedBy && (p.status === 'approved' || p.status === 'rejected')) || !(await recipient(to))) return
  await notify(db, { userId: to, kind: 'proposal_resolved', title: p.title, resourceType: 'proposal', resourceId: id, path: `/proposals/${id}`, dedupeKey: `proposal:${id}:${p.status}`, actorId: p.decidedBy })
}
