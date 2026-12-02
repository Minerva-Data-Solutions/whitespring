import { routes } from '../../../../contracts/routes'
import { portalUnreadNotifications } from '../../../../services/portal'

export default defineApi(routes.portalUnreadNotifications, ({ actor }) => portalUnreadNotifications(actor!))
