import { routes } from '../../../../../contracts/routes'
import { listDeliverables } from '../../../../../services/deliverables'

export default defineApi(routes.listDeliverables, ({ actor, params }) => listDeliverables(actor!, params.id))
