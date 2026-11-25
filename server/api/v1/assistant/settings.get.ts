import { routes } from '../../../contracts/routes'
import { getAssistantSettings } from '../../../services/assistant/settings'

export default defineApi(routes.getAssistantSettings, ({ actor }) => getAssistantSettings(actor!))
