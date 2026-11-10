import { routes } from '../../../contracts/routes'
import { listRequests } from '../../../services/client-requests'

export default defineApi(routes.listRequests, ({ actor, query }) => listRequests(actor!, query))
