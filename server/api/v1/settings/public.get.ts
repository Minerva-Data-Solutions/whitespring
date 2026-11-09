import { routes } from '../../../contracts/routes'
import { getPublicSettings } from '../../../services/settings'

export default defineApi(routes.publicSettings, () => getPublicSettings())
