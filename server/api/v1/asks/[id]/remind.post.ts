import { routes } from '../../../../contracts/routes'
import { remindClient } from '../../../../services/portal/reminders'

export default defineApi(routes.remindClientAsk, ({ actor, params }) => remindClient(actor!, 'ask', params.id))
