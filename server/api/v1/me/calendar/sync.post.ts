import { routes } from '../../../../contracts/routes'
import { syncMyCalendar } from '../../../../services/calendar-sync/connections'

export default defineApi(routes.syncMyCalendar, ({ actor }) => syncMyCalendar(actor!))
