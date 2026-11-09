import { routes } from '../../../contracts/routes'
import { createAgent } from '../../../services/agents'

// Creates the agent and returns its first token once. Replays with the same Idempotency-Key return `token: null`.
export default defineApi(routes.createAgent, ({ actor, body, key }) => createAgent(actor!, body, key))
