import { routes } from '../../../../../contracts/routes'
import { createTaskFromRequest } from '../../../../../services/client-requests'

export default defineApi(routes.createTaskFromRequest, ({ actor, params, body }) => createTaskFromRequest(actor!, params.id, body))
