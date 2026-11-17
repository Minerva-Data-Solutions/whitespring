import { routes } from '../../../../contracts/routes'
import { getSummary } from '../../../../services/goals/summary'

export default defineApi(routes.goalSummary, ({ actor, query }) => getSummary(actor!, query))
