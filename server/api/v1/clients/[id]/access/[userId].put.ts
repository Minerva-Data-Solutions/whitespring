import { routes } from '../../../../../contracts/routes'
import { setClientAccess } from '../../../../../services/client-access'

export default defineApi(routes.setClientAccess, ({ actor, params, body }) => setClientAccess(actor!, params.id, params.userId, body))
