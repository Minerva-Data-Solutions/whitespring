import { routes } from '../../../../contracts/routes'
import { portalRequest } from '../../../../services/portal'

export default defineApi(routes.portalRequest, ({ actor, params }) => portalRequest(actor!, params.id))
