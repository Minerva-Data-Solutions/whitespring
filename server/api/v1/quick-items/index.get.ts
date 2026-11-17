import { routes } from '../../../contracts/routes'
import { listDone } from '../../../services/quick-list/items'

export default defineApi(routes.listDoneQuickItems, ({ actor, query }) => listDone(actor!, query))
