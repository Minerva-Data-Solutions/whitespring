import { actsAsAssistant, proposesOutward, type Actor } from '../services/access/actor'
import { fail } from '../services/errors'
import type { Contract } from './routes'

/**
 * Route-level gate, decided by the contract:
 * - audience (v0.3.0): client users only reach `portal` and `all` routes; internal people never reach `portal` routes.
 * - API tokens (acces-api ticket 02): never a `session` route, and only GET with a `read` token.
 */
export function authorize(contract: Contract, actor: Actor | undefined) {
  if (!actor) return
  const audience = contract.audience ?? 'internal'
  if (actor.role === 'client' ? audience === 'internal' : audience === 'portal') fail(403, 'forbidden')
  if (contract.personOnly && actor.kind !== 'person') fail(403, 'agent_not_allowed')
  // An assistant (OAuth or the in-app chat) never approves, edits or rejects proposals: the person does, in the UI.
  if (contract.personOnly && actsAsAssistant(actor)) fail(403, 'assistant_not_allowed')
  if (!actor.tokenId) return
  if (contract.auth === 'session') fail(403, 'token_not_allowed')
  if (contract.method !== 'get' && actor.scope !== 'write') fail(403, 'insufficient_scope')
}

/**
 * Outward actions (agents-actius 01): an agent never runs them directly, it proposes them (POST /proposals) and a
 * person with the permission approves. With an OAuth token the same person confirms it in the UI. People, with a
 * session or a personal token, are not affected.
 */
export function needsApproval(contract: Contract, actor: Actor | undefined, body: unknown) {
  // Agents, and assistants acting for a person through OAuth (agents-actius 06).
  if (!actor || !proposesOutward(actor) || !contract.approval) return false
  return !contract.approvalIf || contract.approvalIf(body)
}

/** `needsApproval`, plus the checks that read stored data (`approvalWhen`). */
export async function needsApprovalFor(contract: Contract, actor: Actor | undefined, params: unknown, body: unknown) {
  if (!needsApproval(contract, actor, body)) return false
  return !contract.approvalWhen || await contract.approvalWhen({ actor: actor!, params, body })
}

/** Whether an operation is outward for whoever proposes it (proposals): the marker and its conditions. */
export async function isOutward(contract: Contract | undefined, actor: Actor, params: unknown, body: unknown) {
  if (!contract?.approval) return false
  if (contract.approvalIf && !contract.approvalIf(body)) return false
  return !contract.approvalWhen || await contract.approvalWhen({ actor, params, body })
}
