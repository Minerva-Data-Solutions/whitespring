import { routes } from '../../../../../contracts/routes'
import { testDevice } from '../../../../../services/push/subscriptions'

export default defineApi(routes.testPushSubscription, ({ actor, params }) => testDevice(actor!, params.id))
