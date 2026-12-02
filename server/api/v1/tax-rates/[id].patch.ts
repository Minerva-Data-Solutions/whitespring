import { routes } from '../../../contracts/routes'
import { updateTaxRate } from '../../../services/accounting/taxes'

export default defineApi(routes.updateTaxRate, ({ actor, params, body }) => updateTaxRate(actor!, params.id, body))
