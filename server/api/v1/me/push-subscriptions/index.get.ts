import { routes } from '../../../../contracts/routes'
import { listDevices } from '../../../../services/push/subscriptions'

export default defineApi(routes.listPushSubscriptions, ({ actor }) => listDevices(actor!))
