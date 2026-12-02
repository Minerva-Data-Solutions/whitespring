import { routes } from '../../../../contracts/routes'
import { listProjectEntries } from '../../../../services/time'

export default defineApi(routes.listProjectEntries, ({ actor, params, query }) => listProjectEntries(actor!, params.id, query))
