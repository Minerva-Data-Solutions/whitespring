import { routes } from '../../../contracts/routes'
import { getSettings } from '../../../services/settings'

export default defineApi(routes.getSettings, () => getSettings())
