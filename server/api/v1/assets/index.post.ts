import { routes } from '../../../contracts/routes'
import { createAsset } from '../../../services/accounting/assets'

export default defineApi(routes.createAsset, ({ actor, body, key }) => createAsset(actor!, body, key))
