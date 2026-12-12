import { routes } from '../../../contracts/routes'
import { getHourlyPrices } from '../../../services/prices'

export default defineApi(routes.getHourlyPrices, ({ actor }) => getHourlyPrices(actor!))
