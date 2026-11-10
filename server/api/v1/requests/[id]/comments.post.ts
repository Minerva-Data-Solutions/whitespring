import { routes } from '../../../../contracts/routes'
import { commentOnRequest } from '../../../../services/client-requests'

export default defineApi(routes.commentOnRequest, ({ actor, params, body, key }) => commentOnRequest(actor!, params.id, body, key))
