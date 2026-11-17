import { routes } from '../../../contracts/routes'
import { getGoal } from '../../../services/goals/goals'

export default defineApi(routes.getGoal, ({ actor, params }) => getGoal(actor!, params.id))
