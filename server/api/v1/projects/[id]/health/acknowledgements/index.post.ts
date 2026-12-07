import { routes } from '../../../../../../contracts/routes'
import { acknowledgeSignal } from '../../../../../../services/health/acks'

export default defineApi(routes.acknowledgeHealthSignal, ({ actor, params, body, key }) => acknowledgeSignal(actor!, params.id, body, key))
