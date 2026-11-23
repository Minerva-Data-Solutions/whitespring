import { routes } from '../../../contracts/routes'
import { groupDetail } from '../../../services/month-close'

export default defineApi(routes.getMonthCloseGroup, ({ actor, query }) => groupDetail(actor!, query.month, { clientId: query.clientId, legalEntityId: query.legalEntityId ?? null, currency: query.currency }))
