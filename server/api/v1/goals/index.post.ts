import { routes } from '../../../contracts/routes'
import { createGoal } from '../../../services/goals/goals'

export default defineApi(routes.createGoal, ({ actor, body, key }) => createGoal(actor!, body, key))
