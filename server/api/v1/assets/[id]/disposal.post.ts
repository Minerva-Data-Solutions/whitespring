import { routes } from '../../../../contracts/routes'
import { disposeAsset } from '../../../../services/accounting/assets'

export default defineApi(routes.disposeAsset, ({ actor, params, body, key }) => disposeAsset(actor!, params.id, body, key))
