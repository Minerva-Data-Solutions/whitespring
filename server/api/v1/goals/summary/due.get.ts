import { routes } from '../../../../contracts/routes'
import { dueSummaries } from '../../../../services/goals/summary'

export default defineApi(routes.dueSummaries, ({ actor }) => dueSummaries(actor!))
