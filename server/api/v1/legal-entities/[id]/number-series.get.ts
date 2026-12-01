import { routes } from '../../../../contracts/routes'
import { listNumberSeries } from '../../../../services/accounting/series'

export default defineApi(routes.listNumberSeries, ({ actor, params }) => listNumberSeries(actor!, params.id))
