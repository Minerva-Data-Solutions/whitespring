import { routes } from '../../../contracts/routes'
import { expenseFile } from '../../../services/accounting/expense-files'

export default defineApi(routes.downloadExpenseFile, async ({ event, actor, params }) => sendStoredFile(event, await expenseFile(actor!, params.id)))
