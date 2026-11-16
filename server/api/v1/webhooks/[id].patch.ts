import { routes } from '../../../contracts/routes'
import { updateWebhook } from '../../../services/automations/webhooks'

export default defineApi(routes.updateWebhook, ({ actor, params, body }) => updateWebhook(actor!, params.id, body))
