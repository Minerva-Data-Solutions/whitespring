import { routes } from '../../../../contracts/routes'
import { getThread } from '../../../../services/assistant/threads'

export default defineApi(routes.getAssistantThread, ({ actor, params }) => getThread(actor!, params.id))
