import { routes } from '../../../contracts/routes'
import { setAppIcon } from '../../../services/app-identity'

export default defineApi(routes.setAppIcon, ({ actor, body }) => setAppIcon(actor!, body))
