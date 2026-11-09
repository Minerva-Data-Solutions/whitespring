import { routes } from '../../../../../contracts/routes'
import { createDeliverable } from '../../../../../services/deliverables'

export default defineApi(routes.createDeliverable, ({ actor, params, body }) => createDeliverable(actor!, params.id, body))
