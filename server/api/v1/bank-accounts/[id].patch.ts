import { routes } from '../../../contracts/routes'
import { updateBankAccount } from '../../../services/accounting/config'

export default defineApi(routes.updateBankAccount, ({ actor, params, body }) => updateBankAccount(actor!, params.id, body))
