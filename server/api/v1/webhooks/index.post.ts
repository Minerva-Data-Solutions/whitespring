import { routes } from '../../../contracts/routes'
import { createWebhook } from '../../../services/automations/webhooks'

export default defineApi(routes.createWebhook, ({ actor, body }) => createWebhook(actor!, body))
