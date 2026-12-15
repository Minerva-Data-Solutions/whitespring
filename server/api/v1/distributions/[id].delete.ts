import { routes } from '../../../contracts/routes'
import { deleteDistribution } from '../../../services/accounting/distributions'

export default defineApi(routes.deleteDistribution, ({ actor, params }) => deleteDistribution(actor!, params.id))
