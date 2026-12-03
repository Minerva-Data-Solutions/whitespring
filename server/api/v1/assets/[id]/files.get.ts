import { routes } from '../../../../contracts/routes'
import { listAssetFiles } from '../../../../services/accounting/asset-files'

export default defineApi(routes.listAssetFiles, async ({ actor, params, query }) => listAssetFiles(actor!, params.id, query))
