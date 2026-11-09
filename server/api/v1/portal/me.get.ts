import { routes } from '../../../contracts/routes'
import { portalMe } from '../../../services/client-access'

export default defineApi(routes.portalMe, ({ actor }) => portalMe(actor!))
