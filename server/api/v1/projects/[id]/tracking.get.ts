import { routes } from '../../../../contracts/routes'
import { getProjectTracking } from '../../../../services/tracking'

export default defineApi(routes.getProjectTracking, ({ actor, params }) => getProjectTracking(actor!, params.id))
