import { routes } from '../../../../../contracts/routes'
import { listUpdates } from '../../../../../services/updates'

export default defineApi(routes.listUpdates, ({ actor, params }) => listUpdates(actor!, params.id))
