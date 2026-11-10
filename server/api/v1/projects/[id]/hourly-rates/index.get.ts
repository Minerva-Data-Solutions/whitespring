import { routes } from '../../../../../contracts/routes'
import { listHourlyRates } from '../../../../../services/hourly'

export default defineApi(routes.listHourlyRates, ({ actor, params }) => listHourlyRates(actor!, params.id))
