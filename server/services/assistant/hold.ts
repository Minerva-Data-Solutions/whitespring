// What the in-app assistant may not do on its own (agent-chat 05, 09), for both ways in — the tool loop (via 1) and
// Codex calling /mcp (via 2): destructive calls wait as pending actions, outward calls become a proposal of the person,
// linked to the thread. The person decides with their own session (actions.ts).
import { eq } from 'drizzle-orm'
import { getDb } from '../../database'
import { assistantActions, assistantThreads } from '../../database/schema'
import { LOADABLE, MAX_TOOLSETS } from '../../assistant/tools'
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

/** Load a tool group for the rest of a thread (at most MAX_TOOLSETS), from Codex through /mcp. */
export async function loadToolsetInThread(threadId: string, raw: string) {
  const group = LOADABLE.find(t => t.toLowerCase() === raw.trim().toLowerCase())
  if (!group) return { error: { code: 'unknown_toolset', allowed: LOADABLE } }
  const db = getDb()
  const [t] = await db.select({ toolsets: assistantThreads.toolsets }).from(assistantThreads).where(eq(assistantThreads.id, threadId))
  if (!t) return { error: { code: 'not_found' } }
  if (t.toolsets.includes(group)) return { loaded: t.toolsets, note: 'Already loaded.' }
  if (t.toolsets.length >= MAX_TOOLSETS) return { error: { code: 'too_many_toolsets', loaded: t.toolsets } }
  const loaded = [...t.toolsets, group]
  await db.update(assistantThreads).set({ toolsets: loaded }).where(eq(assistantThreads.id, threadId))
  return { loaded, note: 'The tools of this group are available from the person\'s next message.' }
}

export const WAITING = {
  destructive: 'The person confirms or rejects it in the thread. Do not call it again.',
  approval: 'Amounts or what the client sees: the person confirms it in the thread. Do not call it again.',
}
