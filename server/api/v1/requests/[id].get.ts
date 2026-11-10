import { routes } from '../../../contracts/routes'
import { getRequest } from '../../../services/client-requests'

export default defineApi(routes.getRequest, ({ actor, params }) => getRequest(actor!, params.id))
