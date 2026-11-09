import { routes } from '../../../contracts/routes'
import { dailyTotals } from '../../../services/time'

// Closed hours per local day in [fromDate, toDate) for the actor or another visible person.
export default defineApi(routes.dailyTotals, ({ actor, query }) => dailyTotals(actor!, query))
