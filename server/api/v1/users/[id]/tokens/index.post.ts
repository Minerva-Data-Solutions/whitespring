import { routes } from '../../../../../contracts/routes'
import { issueAgentToken } from '../../../../../services/agents'

// Admin only, agents only. Returns the secret once.
export default defineApi(routes.issueAgentToken, ({ actor, params, body }) => issueAgentToken(actor!, params.id, body))
