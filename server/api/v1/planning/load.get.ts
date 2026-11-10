import { routes } from '../../../contracts/routes'
import { planningLoad } from '../../../services/planning'

export default defineApi(routes.planningLoad, ({ actor, query }) => planningLoad(actor!, query))
