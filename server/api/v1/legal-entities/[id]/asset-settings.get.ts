import { routes } from '../../../../contracts/routes'
import { getAssetSettings } from '../../../../services/accounting/asset-settings'

export default defineApi(routes.getAssetSettings, ({ actor, params }) => getAssetSettings(actor!, params.id))
