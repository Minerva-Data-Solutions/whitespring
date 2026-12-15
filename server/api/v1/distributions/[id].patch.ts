import { routes } from '../../../contracts/routes'
import { updateDistribution } from '../../../services/accounting/distributions'

export default defineApi(routes.updateDistribution, ({ actor, params, body }) => updateDistribution(actor!, params.id, body))
