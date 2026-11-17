import { routes } from '../../../../contracts/routes'
import { losePlanned } from '../../../../services/pipeline/planned-projects'

export default defineApi(routes.losePlannedProject, ({ actor, params, body }) => losePlanned(actor!, params.id, body))
