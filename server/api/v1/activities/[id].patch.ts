import { routes } from '../../../contracts/routes'
import { updateActivity } from '../../../services/pipeline/activities'

export default defineApi(routes.updateClientActivity, ({ actor, params, body }) => updateActivity(actor!, params.id, body))
