import { routes } from '../../../contracts/routes'
import { portalHome } from '../../../services/portal'

export default defineApi(routes.portalHome, ({ actor }) => portalHome(actor!))
