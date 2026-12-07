import { routes } from '../../../../../contracts/routes'
import { listHealthChanges } from '../../../../../services/health/check'

export default defineApi(routes.listProjectHealthChanges, ({ actor, params, query }) => listHealthChanges(actor!, params.id, query))
