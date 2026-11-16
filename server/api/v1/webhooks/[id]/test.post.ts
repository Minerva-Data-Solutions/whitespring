import { routes } from '../../../../contracts/routes'
import { testWebhook } from '../../../../services/automations/webhooks'

export default defineApi(routes.testWebhook, ({ actor, params }) => testWebhook(actor!, params.id))
