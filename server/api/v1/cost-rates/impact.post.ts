import { routes } from '../../../contracts/routes'
import { rateImpact } from '../../../services/rates'

export default defineApi(routes.rateImpact, ({ actor, body }) => rateImpact(actor!, body))
