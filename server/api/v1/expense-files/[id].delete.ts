import { routes } from '../../../contracts/routes'
import { detachExpenseFile } from '../../../services/accounting/expense-files'

export default defineApi(routes.detachExpenseFile, async ({ actor, params }) => detachExpenseFile(actor!, params.id))
