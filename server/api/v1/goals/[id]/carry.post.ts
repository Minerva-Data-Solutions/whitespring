import { routes } from '../../../../contracts/routes'
import { carryGoal } from '../../../../services/goals/goals'

export default defineApi(routes.carryGoal, ({ actor, params, key }) => carryGoal(actor!, params.id, key))
