import { routes } from '../../../../contracts/routes'
import { listDeliveries } from '../../../../services/automations/webhooks'

export default defineApi(routes.listWebhookDeliveries, ({ actor, params, query }) => listDeliveries(actor!, params.id, query))
