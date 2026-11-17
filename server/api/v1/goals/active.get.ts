import { routes } from '../../../contracts/routes'
import { activeGoals } from '../../../services/goals/goals'

export default defineApi(routes.activeGoals, ({ actor }) => activeGoals(actor!))
