import { routes } from '../../../contracts/routes'
import { detachAssetFile } from '../../../services/accounting/asset-files'

export default defineApi(routes.detachAssetFile, async ({ actor, params }) => detachAssetFile(actor!, params.id))
