import { routes } from '../../../contracts/routes'
import { getThread } from '../../../services/agent-threads'

export default defineApi(routes.getThread, ({ actor, params }) => getThread(actor!, params.id))
