import { routes } from '../../../../../contracts/routes'
import { portalAsks } from '../../../../../services/portal'

export default defineApi(routes.portalAsks, ({ actor, params }) => portalAsks(actor!, params.id))
