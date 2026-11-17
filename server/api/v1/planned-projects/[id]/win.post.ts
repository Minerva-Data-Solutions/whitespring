import { routes } from '../../../../contracts/routes'
import { winPlanned } from '../../../../services/pipeline/planned-projects'

export default defineApi(routes.winPlannedProject, ({ actor, params, body, key }) => winPlanned(actor!, params.id, body, key))
