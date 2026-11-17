import { routes } from '../../../contracts/routes'
import { deleteItem } from '../../../services/quick-list/items'

export default defineApi(routes.deleteQuickItem, ({ actor, params }) => deleteItem(actor!, params.id))
