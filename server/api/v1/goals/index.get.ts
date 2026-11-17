import { routes } from '../../../contracts/routes'
import { listGoals } from '../../../services/goals/goals'

export default defineApi(routes.listGoals, ({ actor, query }) => listGoals(actor!, { ...query, includeArchived: query.includeArchived === 'true' }))
