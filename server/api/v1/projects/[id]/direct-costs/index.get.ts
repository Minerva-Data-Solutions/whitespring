import { routes } from '../../../../../contracts/routes'
import { listDirectCosts } from '../../../../../services/rates'

export default defineApi(routes.listDirectCosts, ({ actor, params }) => listDirectCosts(actor!, params.id))
