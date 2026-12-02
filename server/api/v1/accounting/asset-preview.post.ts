import { routes } from '../../../contracts/routes'
import { previewAsset } from '../../../services/accounting/asset-preview'

export default defineApi(routes.previewAsset, ({ actor, body }) => previewAsset(actor!, body))
