import { routes } from '../../../contracts/routes'
import { getToday } from '../../../services/today'

export default defineApi(routes.today, ({ actor }) => getToday(actor!))
