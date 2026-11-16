import { routes } from '../../../../contracts/routes'
import { rotateWebhookSecret } from '../../../../services/automations/webhooks'

export default defineApi(routes.rotateWebhookSecret, ({ actor, params, body }) => rotateWebhookSecret(actor!, params.id, body))
