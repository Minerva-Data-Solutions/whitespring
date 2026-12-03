import { routes } from '../../../contracts/routes'
import { createAssetCategory } from '../../../services/accounting/asset-categories'

export default defineApi(routes.createAssetCategory, ({ actor, body, key }) => createAssetCategory(actor!, body, key))
