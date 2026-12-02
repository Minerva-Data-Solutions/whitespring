import { routes } from '../../../contracts/routes'
import { listExpenseCategories } from '../../../services/accounting/expense-categories'

export default defineApi(routes.listExpenseCategories, ({ actor, query }) => listExpenseCategories(actor!, query))
