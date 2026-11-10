import { routes } from '../../../contracts/routes'
import { setRequestStatus } from '../../../services/client-requests'

export default defineApi(routes.setRequestStatus, ({ actor, params, body }) => setRequestStatus(actor!, params.id, body))
