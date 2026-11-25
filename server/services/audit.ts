import type { DbOrTx } from '../database'
import { auditEvents } from '../database/schema'
import type { Actor } from './access/actor'

/**
 * Append-only business trace. Pass the actor so actions made with an API token record `token_id`.
 * `changes` must already be redacted (no tokens, no private text).
 */
export async function audit(db: DbOrTx, actor: Actor | string | null, action: string, resourceType: string, resourceId: string, changes?: Record<string, unknown>) {
  const actorId = typeof actor === 'string' || actor === null ? actor : actor.userId
  const tokenId = typeof actor === 'object' && actor ? actor.tokenId ?? null : null
  // An approved proposal: the approver is the actor, the agent that proposed it is recorded too (agents-actius 01).
  const via = typeof actor === 'object' && actor?.via ? { viaProposal: actor.via.proposalId, proposedBy: actor.via.proposedBy }
    : typeof actor === 'object' && actor?.automation ? { via: 'automation', ruleId: actor.automation.ruleId }
      // The in-app assistant (agent-chat): «via l'assistent», with its thread; never the conversation text.
      : typeof actor === 'object' && actor?.assistant ? { client: actor.assistant.via === 'codex' ? 'assistant-codex' : 'assistant', assistantThread: actor.assistant.threadId } : null
  await db.insert(auditEvents).values({ actorId, tokenId, action, resourceType, resourceId, changes: via ? { ...changes, ...via } : changes ?? null })
}
