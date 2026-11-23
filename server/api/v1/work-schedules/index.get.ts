import { routes } from '../../../contracts/routes'
import { listSchedules } from '../../../services/capacity/availability'

export default defineApi(routes.listWorkSchedules, ({ actor, query }) => listSchedules(actor!, query.userId))
