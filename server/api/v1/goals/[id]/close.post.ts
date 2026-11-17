import { routes } from '../../../../contracts/routes'
import { closeGoal } from '../../../../services/goals/goals'

export default defineApi(routes.closeGoal, ({ actor, params, body }) => closeGoal(actor!, params.id, body))
