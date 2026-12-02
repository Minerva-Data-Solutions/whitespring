import { routes } from '../../../../contracts/routes'
import { listExpenseFiles } from '../../../../services/accounting/expense-files'

export default defineApi(routes.listExpenseFiles, async ({ actor, params, query }) => listExpenseFiles(actor!, params.id, query))
