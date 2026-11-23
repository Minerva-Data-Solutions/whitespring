import { routes } from '../../../contracts/routes'
import { importHolidays } from '../../../services/capacity/availability'

export default defineApi(routes.importHolidays, ({ actor, body }) => importHolidays(actor!, body.csv))
