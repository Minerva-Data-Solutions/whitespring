import { routes } from '../../../../contracts/routes'
import { createTaxRate } from '../../../../services/accounting/taxes'

export default defineApi(routes.createTaxRate, ({ actor, params, body, key }) => createTaxRate(actor!, params.id, body, key))
