import { routes } from '../../../../contracts/routes'
import { remindClient } from '../../../../services/portal/reminders'

export default defineApi(routes.remindDeliverableVersion, ({ actor, params }) => remindClient(actor!, 'version', params.id))
