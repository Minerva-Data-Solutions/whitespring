import { routes } from '../../../../../contracts/routes'
import { updateDirectCost } from '../../../../../services/rates'

export default defineApi(routes.updateDirectCost, ({ actor, params, body }) => updateDirectCost(actor!, params.id, params.costId, body))
