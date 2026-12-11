import { routes } from '../../../../contracts/routes'
import { getChain } from '../../../../services/chain'

export default defineApi(routes.getProjectChain, ({ actor, params }) => getChain(actor!, params.id))
