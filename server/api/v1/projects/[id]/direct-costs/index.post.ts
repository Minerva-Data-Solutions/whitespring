import { routes } from '../../../../../contracts/routes'
import { addDirectCost } from '../../../../../services/rates'

export default defineApi(routes.addDirectCost, ({ actor, params, body, key }) => addDirectCost(actor!, params.id, body, key))
