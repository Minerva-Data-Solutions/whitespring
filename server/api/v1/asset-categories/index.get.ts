import { routes } from '../../../contracts/routes'
import { listAssetCategories } from '../../../services/accounting/asset-categories'

export default defineApi(routes.listAssetCategories, ({ actor, query }) => listAssetCategories(actor!, query))
