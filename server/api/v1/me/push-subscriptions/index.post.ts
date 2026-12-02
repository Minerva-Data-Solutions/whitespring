import { routes } from '../../../../contracts/routes'
import { registerDevice } from '../../../../services/push/subscriptions'

export default defineApi(routes.createPushSubscription, ({ actor, body, event }) => registerDevice(actor!, body, getHeader(event, 'user-agent')))
