import { routes } from '../../../../contracts/routes'
import { getNotificationPreferences } from '../../../../services/notifications'

export default defineApi(routes.getNotificationPreferences, ({ actor }) => getNotificationPreferences(actor!))
