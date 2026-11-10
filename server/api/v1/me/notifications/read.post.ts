import { routes } from '../../../../contracts/routes'
import { markRead } from '../../../../services/notifications'

export default defineApi(routes.markNotificationsRead, ({ actor, body }) => markRead(actor!, body))
