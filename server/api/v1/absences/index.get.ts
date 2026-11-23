import { routes } from '../../../contracts/routes'
import { listAbsences } from '../../../services/capacity/availability'

export default defineApi(routes.listAbsences, ({ actor, query }) => listAbsences(actor!, query))
