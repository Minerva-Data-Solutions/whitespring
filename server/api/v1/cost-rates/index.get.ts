import { routes } from '../../../contracts/routes'
import { listRates } from '../../../services/rates'

export default defineApi(routes.listRates, ({ actor }) => listRates(actor!))
