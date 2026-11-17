import { routes } from '../../../../contracts/routes'
import { moveItem } from '../../../../services/quick-list/items'

export default defineApi(routes.moveQuickItem, ({ actor, params, body }) => moveItem(actor!, params.id, body))
