import { routes } from '../../../contracts/routes'
import { addHoliday } from '../../../services/capacity/availability'

export default defineApi(routes.addHoliday, ({ actor, body }) => addHoliday(actor!, body))
