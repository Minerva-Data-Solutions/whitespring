import { routes } from '../../../../contracts/routes'
import { reopenClose } from '../../../../services/month-close'

export default defineApi(routes.reopenMonthClose, ({ actor, params, body }) => reopenClose(actor!, params.id, body))
