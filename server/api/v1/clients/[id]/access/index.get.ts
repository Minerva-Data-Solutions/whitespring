import { routes } from '../../../../../contracts/routes'
import { listClientAccess } from '../../../../../services/client-access'

export default defineApi(routes.listClientAccess, ({ actor, params }) => listClientAccess(actor!, params.id))
