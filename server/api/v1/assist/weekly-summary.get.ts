import { routes } from '../../../contracts/routes'
import { weeklySummary } from '../../../services/assist/weekly-summary'

export default defineApi(routes.weeklySummary, ({ actor, query }) => weeklySummary(actor!, query))
