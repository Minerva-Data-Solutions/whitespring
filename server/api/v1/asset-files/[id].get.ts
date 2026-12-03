import { routes } from '../../../contracts/routes'
import { assetFile } from '../../../services/accounting/asset-files'

export default defineApi(routes.downloadAssetFile, async ({ event, actor, params }) => sendStoredFile(event, await assetFile(actor!, params.id)))
