import { routes } from '../../../../contracts/routes'
import { updateThread } from '../../../../services/assistant/threads'

export default defineApi(routes.updateAssistantThread, ({ actor, params, body }) => updateThread(actor!, params.id, body))
