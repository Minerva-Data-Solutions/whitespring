import { routes } from '../../../contracts/routes'
import { calculate } from '../../../services/accounting/invoices'

export default defineApi(routes.calculateDocument, ({ actor, body }) => calculate(actor!, body))
