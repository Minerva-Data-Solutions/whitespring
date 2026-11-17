import { routes } from '../../../../contracts/routes'
import { setGoalDone } from '../../../../services/goals/goals'

export default defineApi(routes.undoGoal, ({ actor, params }) => setGoalDone(actor!, params.id, false))
