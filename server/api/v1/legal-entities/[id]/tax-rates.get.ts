import { routes } from '../../../../contracts/routes'
import { listTaxRates } from '../../../../services/accounting/taxes'

export default defineApi(routes.listTaxRates, ({ actor, params, query }) => listTaxRates(actor!, params.id, query))
