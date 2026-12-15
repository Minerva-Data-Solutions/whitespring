import { routes } from '../../../contracts/routes'
import { createDistribution } from '../../../services/accounting/distributions'

export default defineApi(routes.createDistribution, ({ actor, body, key }) => createDistribution(actor!, body, key))
