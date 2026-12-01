import { routes } from '../../../../contracts/routes'
import { setBillingPlan } from '../../../../services/accounting/quote-billing'

export default defineApi(routes.setQuoteBillingPlan, ({ actor, params, body }) => setBillingPlan(actor!, params.id, body))
