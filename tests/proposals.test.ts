// v0.7.0 agents-actius OR-1: outward actions go through proposals that a person approves (product/specs/agents-actius.md,
// behaviors 1–3 and 9). Execution is tested with an executor that calls the same services the routes call; the HTTP
// executor itself is exercised end to end in the browser verification.
import { and, eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { needsApproval } from '../server/contracts/authorize'
import { routes, type Contract } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, internalMemberships, proposals, projectUpdates } from '../server/database/schema'
import { grantExecution, loadActor, type Actor } from '../server/services/access/actor'
import { createAgent, updateAgent } from '../server/services/agents'
import { createArea, setAreaMember } from '../server/services/areas'
import { audit } from '../server/services/audit'
import { saveClient } from '../server/services/clients'
import { listNotifications } from '../server/services/notifications'
import { createProject } from '../server/services/projects'
import {
  approveProposal, createProposal, editProposal, expireProposals, getProposal, listProposals, rejectProposal, type Executor,
} from '../server/services/proposals'
import { createUpdate, publishUpdate } from '../server/services/updates'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana') // project owner, will get the publish permission
  const pau = await makeUser('member', 'Pau') // sees the project, no publish permission
  const out = await makeUser('member', 'Out') // publish permission, does not see the project
  const db = getDb()
  for (const who of [ana, out]) await db.update(internalMemberships).set({ canPublish: true }).where(eq(internalMemberships.userId, who.userId))
  const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
  const created = await createAgent(admin, { name: 'Redactor', scope: 'write', expiresInDays: null })
  for (const id of [ana.userId, pau.userId, created.agent.id]) await setAreaMember(admin, area.id, id, true)
  const acme = await saveClient(admin, { name: 'Acme', locale: 'ca', status: 'active' })
  const web = await createProject(admin, { areaId: area.id, name: 'Acme web', clientId: acme.id, ownerId: ana.userId })
  const agent: Actor = { ...(await loadActor(created.agent.id)), tokenId: created.id, scope: 'write' }
  return { admin, ana: await loadActor(ana.userId), pau, out: await loadActor(out.userId), agent, web }
}

/** Runs each operation through the service its route calls, as the actor the route would see. */
const serviceExecutor = (calls: { operation: string, actor: Actor, key: string }[] = [], failAt?: number): Executor => async (op, _c, ctx) => {
  calls.push({ operation: op.operation, actor: ctx.actor, key: ctx.idempotencyKey })
  if (failAt === calls.length - 1) return { ok: false, httpStatus: 409, code: 'stale' }
  if (op.operation === 'publishUpdate') return { ok: true, response: await publishUpdate(ctx.actor, op.params!.id as string, (op.body as { version: number }).version) }
  return { ok: true, response: { ok: true } }
}

describe('approval marker (agents-actius 01)', () => {
  it('agents need a proposal for outward routes; people do not; some routes only for some bodies', () => {
    const agent = { kind: 'agent' } as Actor
    const person = { kind: 'person' } as Actor
    expect(needsApproval(routes.publishUpdate, agent, { version: 1 })).toBe(true)
    expect(needsApproval(routes.publishUpdate, person, { version: 1 })).toBe(false)
    expect(needsApproval(routes.createUpdate, agent, { body: 'x' })).toBe(false) // drafts stay private
    expect(needsApproval(routes.createComment, agent, { audience: 'internal', body: 'x' })).toBe(false)
    expect(needsApproval(routes.createComment, agent, { audience: 'client', body: 'x' })).toBe(true)
    expect(needsApproval(routes.createProject, agent, { name: 'x', agreedAmount: null })).toBe(false)
    expect(needsApproval(routes.createProject, agent, { name: 'x', agreedAmount: '100.00' })).toBe(true)
    expect(needsApproval(routes.reviseBudget, agent, {})).toBe(true)
  })

  it('guard: every route that reaches the client or touches amounts carries the marker (closed list)', () => {
    const marked = Object.entries(routes).filter(([, c]) => (c as Contract).approval).map(([k, c]) => `${k}:${(c as Contract).approval}`).sort()
    expect(marked).toEqual([
      'addDirectCost:finance', 'closeMonthGroup:finance', 'markMonthCloseSent:finance', 'unmarkMonthCloseSent:finance', 'commentOnRequest:publish', 'createAutomation:automation', 'createComment:publish', 'enableAutomation:automation', 'updateAutomation:automation', 'createHourlyRate:finance', 'createProject:finance', 'createPlannedProject:finance', 'updatePlannedProject:finance', 'winPlannedProject:finance',
      'createProjectTemplate:finance', 'updateProjectTemplate:finance', 'actRecurringInvoice:accounting', 'issueInvoice:accounting', 'createInvoicePayment:accounting', 'deleteInvoicePayment:accounting', 'sendInvoice:accounting', 'createInvoiceShareLink:accounting', 'sendQuote:accounting', 'acceptQuote:accounting', 'rejectQuote:accounting', 'createQuoteShareLink:accounting', 'invoiceMonthClose:accounting', 'saveProjectAsTemplate:finance', 'instantiateProjectTemplate:finance', 'createRate:finance', 'createRequestForClient:publish', 'deleteDirectCost:finance', 'moveProject:publish', 'publishPortal:publish', 'withdrawPortalItem:publish', 'publishProjectInfo:publish', 'publishUpdate:publish', 'updateProject:publish',
      'publishVersion:publish', 'reviseBudget:finance', 'changeBudget:finance', 'setCompanyPrice:finance', 'setClientPrice:finance', 'setBilling:finance', 'setBudget:finance', 'setMilestoneSharing:publish',
      'setProjectPortal:publish', 'setRequestStatus:publish', 'updateDeliverable:publish', 'updateMilestone:publish', 'updateVersion:publish', 'setHourBankEnd:finance', 'setHourBankTerms:finance', 'setMonthFixedAmount:finance', 'updateDirectCost:finance', 'updateHourlyRate:finance', 'updateRate:finance', 'withdrawUpdate:publish', 'withdrawVersion:publish',
      'updateClientAsk:publish', 'withdrawClientAsk:publish', 'withdrawProjectLink:publish', 'remindClientAsk:publish', 'remindDeliverableVersion:publish',
    ].sort())
    // A new write route in these families, or with an amount or a client audience in its body, must be marked or
    // listed here as not outward (drafts, previews, internal-only state).
    // Discarding a portal draft or preparing a milestone changes nothing the client sees (client-portal OR-1).
    // Preparing an ask or a fixed link is a draft; looking at what the client sent, or saying a message needs no answer, is the
    // team's own note (client-portal OR-3, OR-4, OR-6).
    // payExpense: recording that an expense was paid (and what the bank charged) moves no money (accounting-expenses OR-3).
    const NOT_OUTWARD = new Set(['createRecurringInvoice', 'previewRecurringInvoice', 'createUpdate', 'editUpdate', 'createDeliverable', 'rateImpact', 'billingImpact', 'createTaskFromRequest', 'linkRequestTask', 'unlinkRequestTask', 'setClientQuota', 'payExpense', 'createTreasuryMovement', 'discardPortalDraft', 'setMilestoneShareDraft', 'addVersion', 'copyVersion', 'createClientAsk', 'reviewAskAnswer', 'markThreadHandled', 'createProjectLink', 'updateProjectLink'])
    const FAMILIES = new Set(['Publishing', 'Economics', 'Requests', 'Deliverables'])
    for (const [name, c] of Object.entries(routes) as [string, Contract][]) {
      // People-only routes never reach an agent, so they never need a proposal.
      if (c.method === 'get' || c.auth !== 'any' || (c.audience ?? 'internal') !== 'internal' || c.multipart === true || c.approval || c.personOnly || NOT_OUTWARD.has(name)) continue
      const keys = Object.keys((c.body as { shape?: object } | undefined)?.shape ?? {})
      const risky = FAMILIES.has(c.tag) || keys.some(k => /amount|budget|audience/i.test(k))
      expect(risky, `${name} looks outward: mark it with approval or add it to NOT_OUTWARD`).toBe(false)
    }
  })
})

describe('proposals (agents-actius 01)', () => {
  it('an agent proposes publishing an update; the owner approves; it runs as the owner on behalf of the agent', async () => {
    const { admin, ana, agent, web } = await setup()
    const draft = await createUpdate(agent, web.id, { title: 'Setmana 45', body: 'Hem acabat el disseny.' })
    const p = await createProposal(agent, { title: 'Publicar la setmana 45', reason: 'Resum setmanal', operations: [{ operation: 'publishUpdate', params: { id: draft.id }, body: { version: draft.version } }] })
    expect(p).toMatchObject({ status: 'pending', required: ['publish'], projectId: web.id, proposedByKind: 'agent', canApprove: false })
    // The owner can approve (publish permission, sees the project) and is the one told.
    expect((await listNotifications(ana, {})).map(n => [n.kind, n.title, n.path])).toEqual([['proposal_received', 'Publicar la setmana 45', `/proposals/${p.id}`]])
    expect((await getProposal(ana, p.id)).canApprove).toBe(true)
    await expectFail(approveProposal(agent, p.id, { version: p.version }, serviceExecutor()), 403, 'agent_not_allowed')

    const calls: { operation: string, actor: Actor, key: string }[] = []
    const done = await approveProposal(ana, p.id, { version: p.version }, serviceExecutor(calls))
    expect(done).toMatchObject({ status: 'approved', decidedBy: ana.userId, failedStep: null })
    expect(done.operations[0]!.result).toMatchObject({ status: 'done' })
    expect(calls.map(c => [c.operation, c.actor.userId, c.actor.via, c.key])).toEqual([['publishUpdate', ana.userId, { proposalId: p.id, proposedBy: agent.userId }, `proposal:${p.id}:0`]])
    const [u] = await getDb().select().from(projectUpdates).where(eq(projectUpdates.id, draft.id))
    expect(u).toMatchObject({ status: 'published', publishedBy: ana.userId })
    // The publication's audit names both the approver and the agent.
    const [ev] = await getDb().select().from(auditEvents).where(and(eq(auditEvents.resourceId, draft.id), eq(auditEvents.action, 'update.publish')))
    expect(ev).toMatchObject({ actorId: ana.userId, changes: expect.objectContaining({ viaProposal: p.id, proposedBy: agent.userId }) })
    // The agent's owner (the admin who created it) learns the outcome.
    expect((await listNotifications(admin, {})).map(n => n.kind)).toContain('proposal_resolved')
    // Approving again: it is no longer pending.
    await expectFail(approveProposal(ana, p.id, { version: done.version }, serviceExecutor()), 409, 'not_pending')
  })

  it('operations are validated when proposed: known write routes only, valid input, visible resources', async () => {
    const { agent, web } = await setup()
    const base = { title: 'x', reason: 'y' }
    await expectFail(createProposal(agent, { ...base, operations: [{ operation: 'nope' }] }), 400, 'operation_not_allowed')
    await expectFail(createProposal(agent, { ...base, operations: [{ operation: 'listTasks' }] }), 400, 'operation_not_allowed') // reads
    await expectFail(createProposal(agent, { ...base, operations: [{ operation: 'createProposal', body: {} }] }), 400, 'operation_not_allowed')
    await expectFail(createProposal(agent, { ...base, operations: [{ operation: 'createAgent', body: {} }] }), 400, 'operation_not_allowed') // session only
    await expectFail(createProposal(agent, { ...base, operations: [{ operation: 'publishUpdate', params: { id: 'not-a-uuid' }, body: {} }] }), 400, 'operation_invalid')
    await expectFail(createProposal(agent, { ...base, operations: [{ operation: 'publishUpdate', params: { id: crypto.randomUUID() }, body: { version: 1 } }] }), 400, 'operation_invalid')
    const ok = await createProposal(agent, { ...base, operations: [{ operation: 'createComment', params: { id: crypto.randomUUID() }, body: { audience: 'client', body: 'Hola' } }] })
      .catch((e: { data?: { code?: string } }) => e.data?.code)
    expect(ok).toBe('operation_invalid') // unknown deliverable
    const fine = await createProposal(agent, { ...base, operations: [{ operation: 'setProjectPortal', params: { id: web.id }, body: { version: 1, enabled: true } }] })
    expect(fine.operations[0]).toMatchObject({ operation: 'setProjectPortal', method: 'PATCH', path: '/projects/{id}/portal', outward: true, editable: [] })
  })

  it('only people who could do it themselves and see the project can see and approve it', async () => {
    const { admin, ana, pau, out, agent, web } = await setup()
    const p = await createProposal(agent, { title: 'Portal', reason: 'r', operations: [{ operation: 'setProjectPortal', params: { id: web.id }, body: { version: 1, enabled: true } }] })
    expect((await listProposals(ana)).map(x => x.id)).toEqual([p.id])
    expect(await listProposals(pau)).toEqual([]) // no publish permission
    expect(await listProposals(out)).toEqual([]) // does not see the project
    await expectFail(getProposal(pau, p.id), 404)
    await expectFail(approveProposal(out, p.id, { version: p.version }, serviceExecutor()), 404)
    expect((await listProposals(agent)).map(x => x.id)).toEqual([p.id]) // its own
    expect((await listProposals(admin)).map(x => x.id)).toEqual([p.id]) // the agent's owner
    expect((await listProposals(ana, { mine: 'to_approve' })).length).toBe(1)
    // Losing the permission before approving: refused, nothing runs.
    await getDb().update(internalMemberships).set({ canPublish: false }).where(eq(internalMemberships.userId, ana.userId))
    const calls: { operation: string, actor: Actor, key: string }[] = []
    await expectFail(approveProposal(await loadActor(ana.userId), p.id, { version: p.version }, serviceExecutor(calls)), 404)
    expect(calls).toEqual([])
  })

  it('texts can be retouched before approving; ids and other fields cannot; every change is kept', async () => {
    const { ana, agent, web } = await setup()
    const p = await createProposal(agent, { title: 'Sol·licitud', reason: 'r', operations: [{ operation: 'createRequestForClient', params: { id: web.id }, body: { kind: 'question', title: 'Dubte', body: 'Text de l\'agent' } }] })
    expect(p.operations[0]!.editable.sort()).toEqual(['body', 'title'])
    await expectFail(editProposal(ana, p.id, { version: p.version, edits: [{ step: 0, field: 'kind', value: 'issue' }] }), 400, 'operation_not_allowed')
    await expectFail(editProposal(ana, p.id, { version: p.version, edits: [{ step: 3, field: 'body', value: 'x' }] }), 400, 'operation_not_allowed')
    await expectFail(editProposal(ana, p.id, { version: p.version, edits: [{ step: 0, field: 'title', value: '' }] }), 400, 'operation_invalid')
    await expectFail(editProposal(agent, p.id, { version: p.version, edits: [{ step: 0, field: 'body', value: 'x' }] }), 403, 'agent_not_allowed')
    const e = await editProposal(ana, p.id, { version: p.version, edits: [{ step: 0, field: 'body', value: 'Text revisat' }] })
    expect(e.operations[0]!.body).toMatchObject({ body: 'Text revisat', kind: 'question' })
    expect(e.edits).toEqual([expect.objectContaining({ step: 0, field: 'body', before: 'Text de l\'agent', after: 'Text revisat', editedBy: ana.userId })])
    await expectFail(editProposal(ana, p.id, { version: p.version, edits: [{ step: 0, field: 'body', value: 'y' }] }), 409, 'stale')
    await expectFail(approveProposal(ana, p.id, { version: p.version }, serviceExecutor()), 409, 'stale')
  })

  it('a failing step stops the run: earlier steps stay done, later ones are skipped', async () => {
    const { ana, agent, web } = await setup()
    const op = { operation: 'setMilestoneSharing', params: { id: web.id, mid: crypto.randomUUID() }, body: { shared: true } }
    const p = await createProposal(agent, { title: 'Tres', reason: 'r', operations: [op, op, op] })
    const done = await approveProposal(ana, p.id, { version: p.version }, serviceExecutor([], 1))
    expect(done).toMatchObject({ status: 'failed', failedStep: 1 })
    expect(done.operations.map(o => o.result?.status)).toEqual(['done', 'failed', 'skipped'])
    expect(done.operations[1]!.result).toEqual({ status: 'failed', httpStatus: 409, code: 'stale' })
    expect(await getDb().select().from(auditEvents).where(and(eq(auditEvents.resourceId, p.id), eq(auditEvents.action, 'proposal.fail')))).toHaveLength(1)
  })

  it('concurrent approvals run it once', async () => {
    const { ana, agent, web } = await setup()
    const p = await createProposal(agent, { title: 'Una', reason: 'r', operations: [{ operation: 'setProjectPortal', params: { id: web.id }, body: { version: 1, enabled: true } }] })
    const calls: { operation: string, actor: Actor, key: string }[] = []
    const results = await Promise.allSettled([1, 2, 3].map(() => approveProposal(ana, p.id, { version: p.version }, serviceExecutor(calls))))
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1)
    expect(calls).toHaveLength(1)
  })

  it('reject needs a comment the proposer sees; pending proposals expire after 7 days and never run', async () => {
    const { admin, ana, agent, web } = await setup()
    const op = { operation: 'setProjectPortal', params: { id: web.id }, body: { version: 1, enabled: true } }
    const a = await createProposal(agent, { title: 'A', reason: 'r', operations: [op] })
    const r = await rejectProposal(ana, a.id, { version: a.version, comment: 'Encara no' })
    expect(r).toMatchObject({ status: 'rejected', decisionComment: 'Encara no', decidedByName: 'Ana' })
    expect((await getProposal(agent, a.id)).decisionComment).toBe('Encara no')

    const b = await createProposal(agent, { title: 'B', reason: 'r', operations: [op] })
    await getDb().update(proposals).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(proposals.id, b.id))
    await expectFail(approveProposal(ana, b.id, { version: b.version }, serviceExecutor()), 409, 'expired')
    expect((await getProposal(ana, b.id)).status).toBe('expired')
    expect(await expireProposals()).toBe(0) // already closed, idempotent
    expect((await listNotifications(admin, {})).filter(n => n.kind === 'proposal_resolved').map(n => n.title).sort()).toEqual(['A', 'B'])
  })

  it('the agent owner can be changed by the admin; null sends notices to the admins', async () => {
    const { admin, ana, agent } = await setup()
    await updateAgent(admin, agent.userId, { ownerId: ana.userId })
    await expectFail(updateAgent(admin, agent.userId, { ownerId: agent.userId }), 400, 'invalid_user') // agents own nothing
    expect((await listProposals(ana)).length).toBe(0)
  })

  it('the execution credential is in-process, per proposal and revocable', async () => {
    const { ana } = await setup()
    const g = grantExecution({ ...ana, via: { proposalId: 'p', proposedBy: 'a' } })
    expect(g.nonce.length).toBeGreaterThan(40)
    expect(g.revoke()).toBe(true)
    expect(g.revoke()).toBe(false)
    // Audit of an action made through a proposal names the proposer.
    await audit(getDb(), { ...ana, via: { proposalId: 'p1', proposedBy: 'agent-1' } }, 'x.y', 'thing', 'id-1', { a: 1 })
    const [ev] = await getDb().select().from(auditEvents).where(eq(auditEvents.resourceId, 'id-1'))
    expect(ev!.changes).toEqual({ a: 1, viaProposal: 'p1', proposedBy: 'agent-1' })
  })
})
