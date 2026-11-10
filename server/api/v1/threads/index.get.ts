import { routes } from '../../../contracts/routes'
import { listThreads } from '../../../services/agent-threads'

export default defineApi(routes.listThreads, ({ actor, query }) => listThreads(actor!, query))
