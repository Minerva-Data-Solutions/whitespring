import { routes } from '../../../../../contracts/routes'
import { deleteDirectCost } from '../../../../../services/rates'

export default defineApi(routes.deleteDirectCost, ({ actor, params }) => deleteDirectCost(actor!, params.id, params.costId))
