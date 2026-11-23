import { routes } from '../../../contracts/routes'
import { capacity } from '../../../services/capacity/forecast'

export default defineApi(routes.getCapacity, ({ actor, query }) => capacity(actor!, query))
