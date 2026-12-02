import { routes } from '../../../contracts/routes'
import { expenseSummary } from '../../../services/accounting/expense-exports'

export default defineApi(routes.expenseSummary, ({ actor, query }) => expenseSummary(actor!, query))
