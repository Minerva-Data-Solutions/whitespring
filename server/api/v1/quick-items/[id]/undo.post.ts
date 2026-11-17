import { routes } from '../../../../contracts/routes'
import { reopenItem } from '../../../../services/quick-list/items'

export default defineApi(routes.reopenQuickItem, ({ actor, params, body }) => reopenItem(actor!, params.id, body))
