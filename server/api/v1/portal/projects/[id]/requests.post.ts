import { routes } from '../../../../../contracts/routes'
import { portalCreateRequest } from '../../../../../services/portal'

export default defineApi(routes.portalCreateRequest, ({ actor, params, body, key }) => portalCreateRequest(actor!, params.id, body, key))
