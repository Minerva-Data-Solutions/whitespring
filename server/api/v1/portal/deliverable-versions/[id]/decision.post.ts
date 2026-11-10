import { routes } from '../../../../../contracts/routes'
import { portalDecide } from '../../../../../services/portal'

export default defineApi(routes.portalDecide, ({ actor, params, body, key }) => portalDecide(actor!, params.id, body, key))
