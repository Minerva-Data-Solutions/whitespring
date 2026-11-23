import { routes } from '../../../../../contracts/routes'
import { setEnd } from '../../../../../services/hour-bank'

export default defineApi(routes.setHourBankEnd, ({ actor, params, body }) => setEnd(actor!, params.id, body))
