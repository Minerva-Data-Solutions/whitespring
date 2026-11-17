import { routes } from '../../../../contracts/routes'
import { setGoalDone } from '../../../../services/goals/goals'

export default defineApi(routes.doneGoal, ({ actor, params }) => setGoalDone(actor!, params.id, true))
