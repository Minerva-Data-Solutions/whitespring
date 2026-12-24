import { routes } from '../../../../contracts/routes'
import { getClientPortal } from '../../../../services/portal/client'

export default defineApi(routes.getClientPortal, ({ actor, params }) => getClientPortal(actor!, params.id))
