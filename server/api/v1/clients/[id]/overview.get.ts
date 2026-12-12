import { routes } from '../../../../contracts/routes'
import { getClientOverview } from '../../../../services/pipeline/client-overview'

export default defineApi(routes.getClientOverview, ({ actor, params }) => getClientOverview(actor!, params.id))
