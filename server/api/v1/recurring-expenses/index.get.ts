import { routes } from '../../../contracts/routes'
import { listRecurringExpenses } from '../../../services/accounting/recurring'

export default defineApi(routes.listRecurringExpenses, ({ actor, query }) => listRecurringExpenses(actor!, query))
