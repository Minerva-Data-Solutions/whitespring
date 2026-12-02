// What the in-app assistant may not do on its own (agent-chat 05, 09), for both ways in — the tool loop (via 1) and
// Codex calling /mcp (via 2): destructive calls wait as pending actions, outward calls become a proposal of the person,
// linked to the thread. The person decides with their own session (actions.ts).
import { eq } from 'drizzle-orm'
import { getDb } from '../../database'
import { assistantActions, assistantThreads } from '../../database/schema'
import { mergeExtra, searchTools } from '../../assistant/tools'
import type { Actor } from '../access/actor'
import { routes, type Contract } from '../../contracts/routes'
import { splitArgs, toRequest } from '../../mcp/tools'
import { actionView } from './threads'

export const ACTION_TTL_MS = 7 * 86_400_000

/** How a call reaches its route with the turn token (Nitro's local fetch in production). */
export type RouteRunner = (req: { method: string, path: string, body?: unknown, headers: Record<string, string> }, token: string) => Promise<{ status: number, json: unknown }>

const shorten = (s: string, n: number) => { const one = s.replace(/\s+/g, ' ').trim(); return one.length > n ? `${one.slice(0, n - 1)}…` : one }

/** A destructive route (or a PATCH that archives or cancels) must wait for the person. */
export function needsConfirm(c: Contract, args: Record<string, unknown>) {
  return c.confirm === 'destructive' && (!c.confirmIf || c.confirmIf(splitArgs(c, args).body))
}

interface Where { threadId: string, messageId: string | null, toolCallId: string }

export async function holdDestructive(at: Where, name: string, args: Record<string, unknown>) {
  const [a] = await getDb().insert(assistantActions).values({ ...at, operation: name, args, kind: 'destructive', expiresAt: new Date(Date.now() + ACTION_TTL_MS) }).returning()
  return actionView(a!)
}

/** The route answered approval_required: propose it as the person's own assistant and link it to the thread. */
export async function proposeForPerson(at: Where, name: string, c: Contract, args: Record<string, unknown>, opts: { runner: RouteRunner, token: string, key: string }) {
  // Nothing of the private thread goes into the proposal, which other approvers may read: the link stays as metadata.
  const p = await opts.runner(toRequest(routes.createProposal, {
    title: shorten(c.summary, 200), reason: 'Demanat a l\'assistent de Whitespring per la persona que el confirma.',
    operations: [{ operation: name, ...splitArgs(c, args) }], idempotencyKey: opts.key.slice(0, 200),
  }), opts.token)
  const proposalId = (p.json as { id?: string } | null)?.id
  if (p.status >= 300 || !proposalId) return { ok: false as const, status: p.status, code: (p.json as { data?: { code?: string } } | null)?.data?.code ?? 'error' }
  const [a] = await getDb().insert(assistantActions).values({ ...at, operation: name, args, kind: 'approval', proposalId, expiresAt: new Date(Date.now() + ACTION_TTL_MS) }).returning()
  return { ok: true as const, proposalId, action: actionView(a!) }
}

/**
 * searchTools for a thread (assistant-transcripts 06): find the tools that match, add them to the thread (newest last,
 * at most MAX_EXTRA) and say what was added. `offered` are the names the model already has.
 */
export async function searchToolsInThread(actor: Actor, threadId: string, query: string, offered: Set<string>) {
  const db = getDb()
  const [t] = await db.select({ extra: assistantThreads.extraTools }).from(assistantThreads).where(eq(assistantThreads.id, threadId))
  if (!t) return { extra: [] as string[], output: { error: { code: 'not_found' } } }
  const found = searchTools(actor, query, offered)
  if (!found.length) return { extra: t.extra, output: { added: [], note: 'No tool matches; try other words (English works best).' } }
  const extra = mergeExtra(t.extra, found.map(f => f.name))
  await db.update(assistantThreads).set({ extraTools: extra }).where(eq(assistantThreads.id, threadId))
  return { extra, output: { added: found.map(f => ({ name: f.name, summary: f.contract.summary })) } }
}

export const WAITING = {
  destructive: 'The person confirms or rejects it in the thread. Do not call it again.',
  approval: 'Amounts, accounting documents or what the client sees: the person confirms it in the thread. Do not call it again.',
}
