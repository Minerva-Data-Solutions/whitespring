import { routes } from '../../../contracts/routes'
import { settingsView, updateSettings } from '../../../services/settings'

export default defineApi(routes.updateSettings, async ({ actor, body }) => settingsView(await updateSettings(actor!, body)))
