import { routes } from '../../../contracts/routes'
import { adminDisconnectCalendar } from '../../../services/calendar-sync/connections'

export default defineApi(routes.adminDisconnectCalendar, ({ actor, params }) => adminDisconnectCalendar(actor!, params.id))
