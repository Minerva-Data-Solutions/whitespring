import { routes } from '../../../../contracts/routes'
import { setWebhookStatus } from '../../../../services/automations/webhooks'

export default defineApi(routes.archiveWebhook, ({ actor, params, body }) => setWebhookStatus(actor!, params.id, body, 'archived'))
