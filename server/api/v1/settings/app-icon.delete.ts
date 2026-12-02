import { routes } from '../../../contracts/routes'
import { removeAppIcon } from '../../../services/app-identity'

export default defineApi(routes.removeAppIcon, ({ actor }) => removeAppIcon(actor!))
