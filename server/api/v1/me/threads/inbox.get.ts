import { routes } from '../../../../contracts/routes'
import { inbox } from '../../../../services/agent-threads'

export default defineApi(routes.threadInbox, ({ actor, query }) => inbox(actor!, query))
