import { routes } from '../../../../contracts/routes'
import { setWebhookStatus } from '../../../../services/automations/webhooks'

export default defineApi(routes.enableWebhook, ({ actor, params, body }) => setWebhookStatus(actor!, params.id, body, 'enabled'))
