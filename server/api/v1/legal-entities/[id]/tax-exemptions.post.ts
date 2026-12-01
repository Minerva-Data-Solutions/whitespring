import { routes } from '../../../../contracts/routes'
import { createTaxExemption } from '../../../../services/accounting/taxes'

export default defineApi(routes.createTaxExemption, ({ actor, params, body, key }) => createTaxExemption(actor!, params.id, body, key))
