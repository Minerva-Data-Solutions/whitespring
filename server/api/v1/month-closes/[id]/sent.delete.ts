import { routes } from '../../../../contracts/routes'
import { unmarkSent } from '../../../../services/month-close'

export default defineApi(routes.unmarkMonthCloseSent, ({ actor, params, query }) => unmarkSent(actor!, params.id, query))
