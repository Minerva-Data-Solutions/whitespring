import { routes } from '../../../../contracts/routes'
import { setAssetSettings } from '../../../../services/accounting/asset-settings'

export default defineApi(routes.setAssetSettings, ({ actor, params, body }) => setAssetSettings(actor!, params.id, body))
