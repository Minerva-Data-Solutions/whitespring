import { routes } from '../../../../contracts/routes'
import { portalNotificationPreferences } from '../../../../services/portal'

export default defineApi(routes.portalNotificationPreferences, ({ actor }) => portalNotificationPreferences(actor!))
