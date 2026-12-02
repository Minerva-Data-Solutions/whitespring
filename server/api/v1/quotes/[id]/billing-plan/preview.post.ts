import { routes } from '../../../../../contracts/routes'
import { previewBillingPlan } from '../../../../../services/accounting/quote-billing'

export default defineApi(routes.previewQuoteBillingPlan, ({ actor, params, body }) => previewBillingPlan(actor!, params.id, body))
