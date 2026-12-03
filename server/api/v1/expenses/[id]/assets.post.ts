import { routes } from '../../../../contracts/routes'
import { convertExpenseToAssets } from '../../../../services/accounting/expense-assets'

export default defineApi(routes.convertExpenseToAssets, ({ actor, params, body, key }) => convertExpenseToAssets(actor!, params.id, body, key))
