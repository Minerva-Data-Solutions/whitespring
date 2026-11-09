import type { Actor } from '../services/access/actor'
import { fail } from '../services/errors'
import type { Contract } from './routes'

/**
 * What an API token may reach, decided by the route's contract (acces-api ticket 02): never a `session` route
 * (token, people, agent, invitation and settings management), and only GET with a `read` token.
 */
export function authorize(contract: Contract, actor: Actor | undefined) {
  if (!actor?.tokenId) return
  if (contract.auth === 'session') fail(403, 'token_not_allowed')
  if (contract.method !== 'get' && actor.scope !== 'write') fail(403, 'insufficient_scope')
}
