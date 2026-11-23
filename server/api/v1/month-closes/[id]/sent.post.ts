import { routes } from '../../../../contracts/routes'
import { markSent } from '../../../../services/month-close'

export default defineApi(routes.markMonthCloseSent, ({ actor, params, body }) => markSent(actor!, params.id, body))
