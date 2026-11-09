import { routes } from '../../../../../contracts/routes'
import { listBudgetRevisions } from '../../../../../services/budgets'

export default defineApi(routes.listBudgetRevisions, ({ actor, params }) => listBudgetRevisions(actor!, params.id))
