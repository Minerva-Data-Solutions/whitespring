import { routes } from '../../../../contracts/routes'
import { listNotifications } from '../../../../services/notifications'

export default defineApi(routes.listNotifications, ({ actor, query }) => listNotifications(actor!, query))
