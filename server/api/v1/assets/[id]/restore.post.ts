import { routes } from '../../../../contracts/routes'
import { restoreAsset } from '../../../../services/accounting/assets'

export default defineApi(routes.restoreAsset, ({ actor, params, body }) => restoreAsset(actor!, params.id, body))
