import { routes } from '../../../../contracts/routes'
import { listActivities } from '../../../../services/pipeline/activities'

export default defineApi(routes.listClientActivities, ({ actor, params, query }) => listActivities(actor!, params.id, query))
