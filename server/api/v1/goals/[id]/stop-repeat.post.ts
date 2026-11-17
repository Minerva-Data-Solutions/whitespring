import { routes } from '../../../../contracts/routes'
import { stopGoalRepeat } from '../../../../services/goals/goals'

export default defineApi(routes.stopGoalRepeat, ({ actor, params, body }) => stopGoalRepeat(actor!, params.id, body))
