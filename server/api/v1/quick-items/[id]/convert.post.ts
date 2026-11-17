import { routes } from '../../../../contracts/routes'
import { convertItem } from '../../../../services/quick-list/items'

export default defineApi(routes.convertQuickItem, ({ actor, params, body, key }) => convertItem(actor!, params.id, body, key))
