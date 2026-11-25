import { routes } from '../../../../contracts/routes'
import { deleteThread } from '../../../../services/assistant/threads'

export default defineApi(routes.deleteAssistantThread, ({ actor, params }) => deleteThread(actor!, params.id))
