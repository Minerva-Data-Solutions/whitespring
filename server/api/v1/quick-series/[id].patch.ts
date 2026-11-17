import { routes } from '../../../contracts/routes'
import { updateSeries } from '../../../services/quick-list/items'

export default defineApi(routes.updateQuickSeries, ({ actor, params, body }) => updateSeries(actor!, params.id, body))
