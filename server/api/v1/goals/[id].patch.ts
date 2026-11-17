import { routes } from '../../../contracts/routes'
import { updateGoal } from '../../../services/goals/goals'

export default defineApi(routes.updateGoal, ({ actor, params, body }) => updateGoal(actor!, params.id, body))
