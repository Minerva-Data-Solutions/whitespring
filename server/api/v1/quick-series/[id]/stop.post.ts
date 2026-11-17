import { routes } from '../../../../contracts/routes'
import { stopSeries } from '../../../../services/quick-list/items'

export default defineApi(routes.stopQuickSeries, ({ actor, params, body }) => stopSeries(actor!, params.id, body))
