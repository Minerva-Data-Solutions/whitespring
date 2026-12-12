import { routes } from '../../../../contracts/routes'
import { changeBudget } from '../../../../services/tracking'

export default defineApi(routes.changeBudget, ({ actor, params, body, key }) => changeBudget(actor!, params.id, body, key))
