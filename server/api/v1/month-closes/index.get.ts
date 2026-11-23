import { routes } from '../../../contracts/routes'
import { listMonth } from '../../../services/month-close'

export default defineApi(routes.listMonthCloses, ({ actor, query }) => listMonth(actor!, query.month))
