import { routes } from '../../../../contracts/routes'
import { disconnectMyCalendar } from '../../../../services/calendar-sync/connections'

export default defineApi(routes.disconnectMyCalendar, ({ actor }) => disconnectMyCalendar(actor!))
