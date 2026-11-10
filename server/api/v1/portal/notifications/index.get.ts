import { routes } from '../../../../contracts/routes'
import { portalNotifications } from '../../../../services/portal'

export default defineApi(routes.portalNotifications, ({ actor, query }) => portalNotifications(actor!, query))
