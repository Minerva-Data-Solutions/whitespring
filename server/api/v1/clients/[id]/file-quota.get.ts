import { routes } from '../../../../contracts/routes'
import { getClientQuota } from '../../../../services/client-quota'

export default defineApi(routes.getClientQuota, ({ actor, params }) => getClientQuota(actor!, params.id))
