import { routes } from '../../../../../contracts/routes'
import { startGoogle } from '../../../../../services/calendar-sync/connections'

export default defineApi(routes.startGoogleCalendar, ({ actor }) => startGoogle(actor!))
