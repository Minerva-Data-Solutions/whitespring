import { routes } from '../../../../contracts/routes'
import { archiveAsset } from '../../../../services/accounting/assets'

export default defineApi(routes.archiveAsset, ({ actor, params, body }) => archiveAsset(actor!, params.id, body))
