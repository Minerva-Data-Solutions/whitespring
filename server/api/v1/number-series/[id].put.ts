import { routes } from '../../../contracts/routes'
import { updateNumberSeries } from '../../../services/accounting/series'

export default defineApi(routes.updateNumberSeries, ({ actor, params, body }) => updateNumberSeries(actor!, params.id, body))
