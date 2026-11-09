import { routes } from '../../../contracts/routes'
import { updateAgent } from '../../../services/agents'

export default defineApi(routes.updateAgent, ({ actor, params, body }) => updateAgent(actor!, params.id, body))
