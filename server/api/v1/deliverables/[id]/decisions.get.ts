import { routes } from '../../../../contracts/routes'
import { listDecisions } from '../../../../services/deliverables'

export default defineApi(routes.listDecisions, ({ actor, params }) => listDecisions(actor!, params.id))
