import { routes } from '../../../contracts/routes'
import { capacityWeek } from '../../../services/capacity/forecast'

export default defineApi(routes.getCapacityWeek, ({ actor, params, query }) => capacityWeek(actor!, params.userId, query.week))
