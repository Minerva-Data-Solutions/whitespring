import { routes } from '../../../contracts/routes'
import { createItem } from '../../../services/quick-list/items'

export default defineApi(routes.createQuickItem, ({ actor, body, key }) => createItem(actor!, body, key))
