import { routes } from '../../../contracts/routes'
import { updateAssetCategory } from '../../../services/accounting/asset-categories'

export default defineApi(routes.updateAssetCategory, ({ actor, params, body }) => updateAssetCategory(actor!, params.id, body))
