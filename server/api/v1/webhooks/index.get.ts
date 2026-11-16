import { routes } from '../../../contracts/routes'
import { listWebhooks } from '../../../services/automations/webhooks'

export default defineApi(routes.listWebhooks, ({ actor }) => listWebhooks(actor!))
