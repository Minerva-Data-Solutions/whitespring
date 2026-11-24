import { routes } from '../../../contracts/routes'
import { setSchedule } from '../../../services/capacity/availability'

export default defineApi(routes.setWorkSchedule, ({ actor, body }) => setSchedule(actor!, body))
