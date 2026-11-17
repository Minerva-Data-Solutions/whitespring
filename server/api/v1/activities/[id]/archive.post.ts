import { routes } from '../../../../contracts/routes'
import { archiveActivity } from '../../../../services/pipeline/activities'

export default defineApi(routes.archiveClientActivity, ({ actor, params, body }) => archiveActivity(actor!, params.id, body))
