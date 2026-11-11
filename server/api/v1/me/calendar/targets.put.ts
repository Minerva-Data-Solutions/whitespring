import { routes } from '../../../../contracts/routes'
import { setCalendarTargets } from '../../../../services/calendar-sync/connections'

export default defineApi(routes.setCalendarTargets, ({ actor, body }) => setCalendarTargets(actor!, body))
