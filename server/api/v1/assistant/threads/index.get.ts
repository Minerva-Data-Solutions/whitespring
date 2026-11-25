import { routes } from '../../../../contracts/routes'
import { listThreads } from '../../../../services/assistant/threads'

export default defineApi(routes.listAssistantThreads, ({ actor, query }) => listThreads(actor!, query))
