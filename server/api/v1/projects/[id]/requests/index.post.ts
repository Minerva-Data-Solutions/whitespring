import { routes } from '../../../../../contracts/routes'
import { createRequestForClient } from '../../../../../services/client-requests'

export default defineApi(routes.createRequestForClient, ({ actor, params, body }) => createRequestForClient(actor!, params.id, body))
