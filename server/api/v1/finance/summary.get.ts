import { routes } from '../../../contracts/routes'
import { financeOverview } from '../../../services/finance'

export default defineApi(routes.financeOverview, ({ actor }) => financeOverview(actor!))
