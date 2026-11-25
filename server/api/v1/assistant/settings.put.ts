import { routes } from '../../../contracts/routes'
import { updateAssistantSettings } from '../../../services/assistant/settings'

export default defineApi(routes.updateAssistantSettings, ({ actor, body }) => updateAssistantSettings(actor!, body))
