import { routes } from '../../../contracts/routes'
import { getDistribution } from '../../../services/accounting/distributions'

export default defineApi(routes.getDistribution, ({ actor, params }) => getDistribution(actor!, params.id))
