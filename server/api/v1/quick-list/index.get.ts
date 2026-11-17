import { routes } from '../../../contracts/routes'
import { getQuickList } from '../../../services/quick-list/items'

export default defineApi(routes.getQuickList, ({ actor }) => getQuickList(actor!))
