import { routes } from '../../../../../contracts/routes'
import { saveMilestone } from '../../../../../services/projects'

export default defineApi(routes.createMilestone, ({ actor, params, body }) => saveMilestone(actor!, params.id, body))
