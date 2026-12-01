import { routes } from '../../../../contracts/routes'
import { createBankAccount } from '../../../../services/accounting/config'

export default defineApi(routes.createBankAccount, ({ actor, params, body, key }) => createBankAccount(actor!, params.id, body, key))
