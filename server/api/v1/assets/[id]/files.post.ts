import { routes } from '../../../../contracts/routes'
import { receiveAssetFile } from '../../../../services/accounting/asset-files'

// multipart/form-data with one `file` part; checked before the body is read, streamed to disk.
export default defineApi(routes.uploadAssetFile, async ({ event, actor, params }) => receiveAssetFile(actor!, params.id, event))
