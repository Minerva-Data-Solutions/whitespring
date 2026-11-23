import { routes } from '../../../contracts/routes'
import { listHolidays } from '../../../services/capacity/availability'

export default defineApi(routes.listHolidays, ({ actor, query }) => listHolidays(actor!, query))
