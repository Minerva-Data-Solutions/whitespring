import { routes } from '../../../contracts/routes'
import { getBankAccount } from '../../../services/accounting/treasury'

export default defineApi(routes.getBankAccount, ({ actor, params }) => getBankAccount(actor!, params.id))
