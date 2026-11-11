import { routes } from '../../../contracts/routes'
import { listCalendarConnections } from '../../../services/calendar-sync/connections'

export default defineApi(routes.listCalendarConnections, ({ actor }) => listCalendarConnections(actor!))
