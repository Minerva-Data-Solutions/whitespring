import { routes } from '../../../../contracts/routes'
import { getOrigin } from '../../../../services/chain'

export default defineApi(routes.getProjectOrigin, ({ actor, params }) => getOrigin(actor!, params.id))
