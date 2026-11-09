import { routes } from '../../../../../contracts/routes'
import { revokeClientAccess } from '../../../../../services/client-access'

export default defineApi(routes.revokeClientAccess, ({ actor, params }) => revokeClientAccess(actor!, params.id, params.userId))
