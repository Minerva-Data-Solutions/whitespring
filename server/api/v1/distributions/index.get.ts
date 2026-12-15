import { routes } from '../../../contracts/routes'
import { listDistributions } from '../../../services/accounting/distributions'

export default defineApi(routes.listDistributions, ({ actor, query }) => listDistributions(actor!, query))
