import { routes } from '../../../contracts/routes'
import { getAsset } from '../../../services/accounting/assets'

export default defineApi(routes.getAsset, ({ actor, params }) => getAsset(actor!, params.id))
