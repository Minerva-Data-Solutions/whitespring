import { routes } from '../../../../../contracts/routes'
import { portalDeliverables } from '../../../../../services/portal'

export default defineApi(routes.portalDeliverables, ({ actor, params }) => portalDeliverables(actor!, params.id))
