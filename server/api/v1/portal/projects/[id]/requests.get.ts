import { routes } from '../../../../../contracts/routes'
import { portalRequests } from '../../../../../services/portal'

export default defineApi(routes.portalRequests, ({ actor, params }) => portalRequests(actor!, params.id))
