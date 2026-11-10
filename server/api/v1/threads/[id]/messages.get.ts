import { routes } from '../../../../contracts/routes'
import { listMessages } from '../../../../services/agent-threads'

export default defineApi(routes.listThreadMessages, ({ actor, params, query }) => listMessages(actor!, params.id, query))
