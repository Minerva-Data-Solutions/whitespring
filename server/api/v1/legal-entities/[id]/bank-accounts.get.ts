import { routes } from '../../../../contracts/routes'
import { listBankAccounts } from '../../../../services/accounting/config'

export default defineApi(routes.listBankAccounts, ({ actor, params, query }) => listBankAccounts(actor!, params.id, query))
