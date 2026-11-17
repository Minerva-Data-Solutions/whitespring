import { routes } from '../../../../contracts/routes'
import { listPlanned } from '../../../../services/pipeline/planned-projects'

export default defineApi(routes.listPlannedProjects, ({ actor, params, query }) => listPlanned(actor!, params.id, query))
