import { routes } from '../../../../contracts/routes'
import { getMyCalendar } from '../../../../services/calendar-sync/connections'

export default defineApi(routes.getMyCalendar, ({ actor }) => getMyCalendar(actor!))
