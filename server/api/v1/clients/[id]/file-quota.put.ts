import { routes } from '../../../../contracts/routes'
import { setClientQuota } from '../../../../services/client-quota'

export default defineApi(routes.setClientQuota, ({ actor, params, body }) => setClientQuota(actor!, params.id, body.fileQuotaBytes))
