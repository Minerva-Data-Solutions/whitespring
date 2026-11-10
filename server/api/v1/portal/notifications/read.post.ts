import { routes } from '../../../../contracts/routes'
import { portalMarkRead } from '../../../../services/portal'

export default defineApi(routes.portalMarkNotificationsRead, ({ actor, body }) => portalMarkRead(actor!, body))
