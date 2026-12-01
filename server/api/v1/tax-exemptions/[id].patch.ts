import { routes } from '../../../contracts/routes'
import { updateTaxExemption } from '../../../services/accounting/taxes'

export default defineApi(routes.updateTaxExemption, ({ actor, params, body }) => updateTaxExemption(actor!, params.id, body))
