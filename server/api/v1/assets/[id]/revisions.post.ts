import { routes } from '../../../../contracts/routes'
import { reviseAsset } from '../../../../services/accounting/assets'

export default defineApi(routes.reviseAsset, ({ actor, params, body, key }) => reviseAsset(actor!, params.id, body, key))
