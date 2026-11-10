import { routes } from '../../../../../contracts/routes'
import { hourlyImpact } from '../../../../../services/hourly'

export default defineApi(routes.billingImpact, ({ actor, params, body }) => hourlyImpact(actor!, params.id, body))
