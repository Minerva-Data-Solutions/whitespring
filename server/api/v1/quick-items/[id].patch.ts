import { routes } from '../../../contracts/routes'
import { updateItem } from '../../../services/quick-list/items'

export default defineApi(routes.updateQuickItem, ({ actor, params, body }) => updateItem(actor!, params.id, body))
