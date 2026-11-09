import { routes } from '../../../../../contracts/routes'
import { portalUpdates } from '../../../../../services/portal'

export default defineApi(routes.portalUpdates, ({ actor, params }) => portalUpdates(actor!, params.id))
