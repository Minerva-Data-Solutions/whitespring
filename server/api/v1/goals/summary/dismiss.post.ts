import { routes } from '../../../../contracts/routes'
import { dismissSummary } from '../../../../services/goals/summary'

export default defineApi(routes.dismissSummary, ({ actor, body }) => dismissSummary(actor!, body))
