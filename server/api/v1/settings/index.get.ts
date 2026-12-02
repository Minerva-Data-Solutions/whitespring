import { routes } from '../../../contracts/routes'
import { getSettings, settingsView } from '../../../services/settings'

export default defineApi(routes.getSettings, async () => settingsView(await getSettings()))
