import type { Actor } from '../services/access/actor'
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
  if (!actor.tokenId) return
  if (contract.auth === 'session') fail(403, 'token_not_allowed')
  if (contract.method !== 'get' && actor.scope !== 'write') fail(403, 'insufficient_scope')
}
