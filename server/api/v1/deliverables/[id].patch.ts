import { routes } from '../../../contracts/routes'
import { updateDeliverable } from '../../../services/deliverables'

export default defineApi(routes.updateDeliverable, ({ actor, params, body }) => updateDeliverable(actor!, params.id, body))
