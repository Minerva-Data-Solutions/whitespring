import { routes } from '../../../../../contracts/routes'
import { portalComment } from '../../../../../services/portal'

export default defineApi(routes.portalComment, ({ actor, params, body, key }) => portalComment(actor!, params.id, body, key))
