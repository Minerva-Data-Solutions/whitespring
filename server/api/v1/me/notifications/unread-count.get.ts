import { routes } from '../../../../contracts/routes'
import { unreadNotifications } from '../../../../services/notifications'

export default defineApi(routes.unreadNotifications, ({ actor }) => unreadNotifications(actor!))
