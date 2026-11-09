import { routes } from '../../../../contracts/routes'
import { projectHoursSummary } from '../../../../services/reports'

export default defineApi(routes.projectSummary, ({ actor, params }) => projectHoursSummary(actor!, params.id))
