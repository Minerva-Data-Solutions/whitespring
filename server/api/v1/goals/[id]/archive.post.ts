import { routes } from '../../../../contracts/routes'
import { archiveGoal } from '../../../../services/goals/goals'

export default defineApi(routes.archiveGoal, ({ actor, params, body }) => archiveGoal(actor!, params.id, body))
