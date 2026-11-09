import { routes } from '../../../contracts/routes'
import { getClient } from '../../../services/clients'

export default defineApi(routes.getClient, ({ actor, params }) => getClient(actor!, params.id))
