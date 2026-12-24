import { routes } from '../../../../contracts/routes'
import { listClientAsks } from '../../../../services/portal/asks'

export default defineApi(routes.listClientAsks, ({ actor, params }) => listClientAsks(actor!, params.id))
