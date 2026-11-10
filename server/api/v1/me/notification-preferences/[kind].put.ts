import { routes } from '../../../../contracts/routes'
import { setNotificationPreference } from '../../../../services/notifications'

export default defineApi(routes.setNotificationPreference, ({ actor, params, body }) => setNotificationPreference(actor!, params.kind, body))
