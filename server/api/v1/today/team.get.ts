import { routes } from '../../../contracts/routes'
import { getTodayTeam } from '../../../services/today'

export default defineApi(routes.todayTeam, ({ actor }) => getTodayTeam(actor!))
