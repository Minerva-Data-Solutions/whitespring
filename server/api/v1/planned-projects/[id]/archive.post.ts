import { routes } from '../../../../contracts/routes'
import { archivePlanned } from '../../../../services/pipeline/planned-projects'

export default defineApi(routes.archivePlannedProject, ({ actor, params, body }) => archivePlanned(actor!, params.id, body))
