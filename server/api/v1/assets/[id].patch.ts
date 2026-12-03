import { routes } from '../../../contracts/routes'
import { updateAsset } from '../../../services/accounting/assets'

export default defineApi(routes.updateAsset, ({ actor, params, body }) => updateAsset(actor!, params.id, body))
