import { routes } from '../../../../contracts/routes'
import { listTaxExemptions } from '../../../../services/accounting/taxes'

export default defineApi(routes.listTaxExemptions, ({ actor, params, query }) => listTaxExemptions(actor!, params.id, query))
