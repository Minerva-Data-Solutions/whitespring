import { routes } from '../../../../contracts/routes'
import { portalSetNotificationPreference } from '../../../../services/portal'

export default defineApi(routes.portalSetNotificationPreference, ({ actor, params, body }) => portalSetNotificationPreference(actor!, params.kind, body))
