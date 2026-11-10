import { routes } from '../../../../../contracts/routes'
import { portalReplyRequest } from '../../../../../services/portal'

export default defineApi(routes.portalReplyRequest, ({ actor, params, body, key }) => portalReplyRequest(actor!, params.id, body, key))
