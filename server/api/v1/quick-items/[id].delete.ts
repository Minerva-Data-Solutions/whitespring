import { routes } from '../../../contracts/routes'
import { deleteItem } from '../../../services/quick-list/items'

export default defineApi(routes.deleteQuickItem, ({ actor, params, query }) => deleteItem(actor!, params.id, { series: query.series === 'true' }))
