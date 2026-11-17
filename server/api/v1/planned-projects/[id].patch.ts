import { routes } from '../../../contracts/routes'
import { updatePlanned } from '../../../services/pipeline/planned-projects'

export default defineApi(routes.updatePlannedProject, ({ actor, params, body }) => updatePlanned(actor!, params.id, body))
