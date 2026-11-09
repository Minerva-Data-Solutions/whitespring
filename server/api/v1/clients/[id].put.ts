import { routes } from '../../../contracts/routes'
import { saveClient } from '../../../services/clients'

export default defineApi(routes.updateClient, ({ actor, params, body }) => saveClient(actor!, body, params.id))
