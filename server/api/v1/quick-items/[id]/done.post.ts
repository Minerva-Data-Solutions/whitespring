import { routes } from '../../../../contracts/routes'
import { completeItem } from '../../../../services/quick-list/items'

export default defineApi(routes.completeQuickItem, ({ actor, params, body }) => completeItem(actor!, params.id, body))
