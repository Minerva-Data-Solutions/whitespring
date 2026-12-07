import { routes } from '../../../contracts/routes'
import { listPortfolio } from '../../../services/health/portfolio'

export default defineApi(routes.listProjectsHealth, ({ actor, query }) => listPortfolio(actor!, query))
