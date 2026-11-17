import { routes } from '../../../../contracts/routes'
import { createPlanned } from '../../../../services/pipeline/planned-projects'

export default defineApi(routes.createPlannedProject, ({ actor, params, body, key }) => createPlanned(actor!, params.id, body, key))
