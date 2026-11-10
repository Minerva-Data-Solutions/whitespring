import { routes } from '../../../contracts/routes'
import { planWeek } from '../../../services/assist/plan-week'

export default defineApi(routes.planWeek, ({ actor, query }) => planWeek(actor!, query))
