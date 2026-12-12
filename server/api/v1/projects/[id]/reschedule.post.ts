import { routes } from '../../../../contracts/routes'
import { reschedule } from '../../../../services/chain'

export default defineApi(routes.rescheduleProject, ({ actor, params, body, key }) => reschedule(actor!, params.id, body, key))
