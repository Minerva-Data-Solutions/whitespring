import { routes } from '../../../../contracts/routes'
import { countGoal } from '../../../../services/goals/goals'

export default defineApi(routes.countGoal, ({ actor, params, body, key }) => countGoal(actor!, params.id, body, key))
