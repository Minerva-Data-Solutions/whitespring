import { routes } from '../../../../contracts/routes'
import { removeDevice } from '../../../../services/push/subscriptions'

export default defineApi(routes.deletePushSubscription, ({ actor, params }) => removeDevice(actor!, params.id))
