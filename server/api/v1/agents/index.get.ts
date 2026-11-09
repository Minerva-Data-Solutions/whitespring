import { routes } from '../../../contracts/routes'
import { listAgents } from '../../../services/agents'

export default defineApi(routes.listAgents, ({ actor }) => listAgents(actor!))
