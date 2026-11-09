import { routes } from '../../../../../contracts/routes'
import { portalComments } from '../../../../../services/portal'

export default defineApi(routes.portalComments, ({ actor, params }) => portalComments(actor!, params.id))
