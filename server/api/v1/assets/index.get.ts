import { routes } from '../../../contracts/routes'
import { listAssets } from '../../../services/accounting/assets'

export default defineApi(routes.listAssets, ({ actor, query }) => listAssets(actor!, query))
