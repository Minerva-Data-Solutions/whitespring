import { routes } from '../../../../contracts/routes'
import { connectCaldav } from '../../../../services/calendar-sync/connections'

export default defineApi(routes.connectCaldav, ({ actor, body }) => connectCaldav(actor!, body))
