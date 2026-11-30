import { routes } from '../../../../contracts/routes'
import { updateChangeItem } from '../../../../services/assistant/transcripts'

export default defineApi(routes.updateAssistantChangeItem, ({ actor, params, body }) => updateChangeItem(actor!, params.id, body))
