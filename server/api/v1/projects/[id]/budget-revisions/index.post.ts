import { routes } from '../../../../../contracts/routes'
import { reviseBudget } from '../../../../../services/budgets'

export default defineApi(routes.reviseBudget, ({ actor, params, body, key }) => reviseBudget(actor!, params.id, body, key))
