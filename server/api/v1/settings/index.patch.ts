import { routes } from '../../../contracts/routes'
import { updateSettings } from '../../../services/settings'

export default defineApi(routes.updateSettings, ({ actor, body }) => updateSettings(actor!, body))
