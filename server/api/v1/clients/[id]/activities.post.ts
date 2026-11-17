import { routes } from '../../../../contracts/routes'
import { createActivity } from '../../../../services/pipeline/activities'

export default defineApi(routes.createClientActivity, ({ actor, params, body, key }) => createActivity(actor!, params.id, body, key))
