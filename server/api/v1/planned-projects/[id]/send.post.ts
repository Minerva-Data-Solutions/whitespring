import { routes } from '../../../../contracts/routes'
import { sendPlanned } from '../../../../services/pipeline/planned-projects'

export default defineApi(routes.sendPlannedProject, ({ actor, params, body }) => sendPlanned(actor!, params.id, body))
