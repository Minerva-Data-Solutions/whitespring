// Pending actions (agent-chat 05, 09): amounts, what the client sees and destructive calls wait in the thread until the
// person decides with their own session — never the turn token (routes are `auth: session`, people only). Confirming
// runs exactly the route the model called, as the person; a proposal is approved through the proposals' own path.
// The tool's answer in the thread is updated, so the model learns the outcome on the next turn.
import { and, eq } from 'drizzle-orm'
import { getDb } from '../../database'
import { assistantActions, assistantMessages, assistantThreads, proposals } from '../../database/schema'
import { routes, type Contract } from '../../contracts/routes'
import { splitArgs } from '../../mcp/tools'
import { actsAsAssistant, type Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { approveProposal, rejectProposal, type Executor } from '../proposals'
import { actionView } from './threads'
import { resourceOf } from './loop'

type ActionRow = typeof assistantActions.$inferSelect

/** The action if its thread is `actor`'s own (404 otherwise), and still pending (409 otherwise). */
async function pendingAction(actor: Actor, id: string) {
  if (actor.kind !== 'person' || actsAsAssistant(actor) || actor.tokenId) fail(403, 'assistant_not_allowed')
  const db = getDb()
  const [row] = await db.select({ a: assistantActions }).from(assistantActions)
    .innerJoin(assistantThreads, eq(assistantThreads.id, assistantActions.threadId))
    .where(and(eq(assistantActions.id, id), eq(assistantThreads.userId, actor.userId)))
  if (!row) notFound()
  const a = row!.a
  if (a.status === 'pending' && a.expiresAt < new Date()) {
    await db.update(assistantActions).set({ status: 'expired' }).where(eq(assistantActions.id, id))
    fail(409, 'action_expired')
  }
  if (a.status !== 'pending') fail(409, a.status === 'expired' ? 'action_expired' : 'not_pending')
  return a
}

/** Write the outcome into the tool's answer the model will read next turn, and the line the person sees. */
async function settle(a: ActionRow, status: ActionRow['status'], result: unknown, toolStatus: string, resource: { type: string, id: string } | null) {
  const db = getDb()
  await db.transaction(async (tx) => {
    await tx.update(assistantActions).set({ status, result: result as never, decidedAt: new Date() }).where(eq(assistantActions.id, a.id))
    const outcome = status === 'confirmed' ? { status: 'confirmed_by_person', result } : status === 'rejected' ? { status: 'rejected_by_person' } : { status: 'failed', error: result }
    await tx.update(assistantMessages).set({
      toolOutput: JSON.stringify(outcome).slice(0, 30_000), toolStatus,
      ...(resource ? { resourceType: resource.type, resourceId: resource.id } : {}),
    }).where(and(eq(assistantMessages.threadId, a.threadId), eq(assistantMessages.toolCallId, a.toolCallId), eq(assistantMessages.role, 'tool')))
    await tx.update(assistantThreads).set({ lastActivityAt: new Date() }).where(eq(assistantThreads.id, a.threadId))
  })
  const [row] = await db.select().from(assistantActions).where(eq(assistantActions.id, a.id))
  return actionView(row!)
}

const contractOf = (name: string) => (routes as Record<string, Contract>)[name]

/** Take the decision atomically: only one confirm or reject wins (the other gets 409 not_pending). */
async function claim(a: ActionRow, to: 'executing' | 'rejected') {
  const won = await getDb().update(assistantActions).set({ status: to, ...(to === 'rejected' ? { decidedAt: new Date() } : {}) })
    .where(and(eq(assistantActions.id, a.id), eq(assistantActions.status, 'pending'))).returning({ id: assistantActions.id })
  if (!won.length) fail(409, 'not_pending')
}

/** Undo a claim when the decision could not be carried out: the card is pending again, nothing was decided. */
async function release(a: ActionRow, from: 'executing' | 'rejected') {
  await getDb().update(assistantActions).set({ status: 'pending', decidedAt: null })
    .where(and(eq(assistantActions.id, a.id), eq(assistantActions.status, from)))
}

/**
 * Confirm a card. For a proposal, `proposalVersion` is the version the person reviewed on the card: if anyone edited
 * the proposal since, 409 stale and nothing runs (the card shows the current content after a reload).
 */
export async function confirmAction(actor: Actor, id: string, exec: Executor, proposalVersion?: number) {
  const a = await pendingAction(actor, id)
  if (a.kind === 'approval') {
    const [p] = await getDb().select({ version: proposals.version }).from(proposals).where(eq(proposals.id, a.proposalId!))
    if (!p) notFound()
    if (proposalVersion === undefined || proposalVersion !== p!.version) fail(409, 'stale')
    await claim(a, 'executing')
    let done
    try { done = await approveProposal(actor, a.proposalId!, { version: p!.version }, exec) }
    catch (err) { await release(a, 'executing'); throw err }
    const ok = done.status === 'approved'
    const response = ok ? done.operations[0]?.result : undefined
    const result = ok ? (response && typeof response === 'object' && 'response' in response ? (response as { response: unknown }).response : null) : { code: 'proposal_failed' }
    await audit(getDb(), actor, 'assistant.action_confirm', 'assistant_action', a.id, { operation: a.operation, proposalId: a.proposalId, ok })
    return settle(a, ok ? 'confirmed' : 'failed', result, ok ? 'done' : 'error', ok ? resourceOf(contractOf(a.operation)!, a.args, result) : null)
  }
  await claim(a, 'executing')
  const c = contractOf(a.operation)
  if (!c) return settle(a, 'failed', { code: 'operation_invalid' }, 'error', null)
  let run
  try { run = await exec({ operation: a.operation, ...splitArgs(c, a.args) }, c, { actor, idempotencyKey: `assistant-action:${a.id}` }) }
  catch (err) { await release(a, 'executing'); throw err }
  await audit(getDb(), actor, 'assistant.action_confirm', 'assistant_action', a.id, { operation: a.operation, ok: run.ok })
  if (!run.ok) return settle(a, 'failed', { status: run.httpStatus, code: run.code }, 'error', null)
  return settle(a, 'confirmed', run.response, 'done', resourceOf(c, a.args, run.response))
}

export async function rejectAction(actor: Actor, id: string) {
  const a = await pendingAction(actor, id)
  await claim(a, 'rejected')
  if (a.kind === 'approval') {
    const [p] = await getDb().select({ version: proposals.version, status: proposals.status }).from(proposals).where(eq(proposals.id, a.proposalId!))
    if (p?.status !== 'pending') {
      // Decided elsewhere meanwhile (approved, running, rejected…): the card takes the real outcome, never «rejected».
      await release(a, 'rejected')
      await syncApprovalActions(a.threadId)
      fail(409, 'not_pending')
    }
    try {
      await rejectProposal(actor, a.proposalId!, { version: p!.version, comment: 'Rebutjada al fil de l\'assistent.' })
    }
    // The proposal could not be rejected (edited meanwhile, say): the card stays pending, so both always agree.
    catch (err) { await release(a, 'rejected'); throw err }
  }
  await audit(getDb(), actor, 'assistant.action_reject', 'assistant_action', a.id, { operation: a.operation })
  return settle(a, 'rejected', null, 'rejected', null)
}

/** A proposal decided elsewhere (the proposals page) closes its card in the thread too. */
export async function syncApprovalActions(threadId: string) {
  const db = getDb()
  const rows = await db.select({ a: assistantActions, status: proposals.status }).from(assistantActions)
    .innerJoin(proposals, eq(proposals.id, assistantActions.proposalId))
    .where(and(eq(assistantActions.threadId, threadId), eq(assistantActions.status, 'pending')))
  for (const { a, status } of rows) {
    if (status === 'approved') await settle(a, 'confirmed', null, 'done', null)
    else if (status === 'rejected' || status === 'expired') await settle(a, status === 'rejected' ? 'rejected' : 'expired', null, 'rejected', null)
    else if (status === 'failed') await settle(a, 'failed', { code: 'proposal_failed' }, 'error', null)
  }
}
