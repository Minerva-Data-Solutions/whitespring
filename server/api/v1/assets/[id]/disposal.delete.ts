import { routes } from '../../../../contracts/routes'
import { undisposeAsset } from '../../../../services/accounting/assets'

export default defineApi(routes.undisposeAsset, ({ actor, params, query }) => undisposeAsset(actor!, params.id, query))
