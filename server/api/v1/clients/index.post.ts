import { routes } from '../../../contracts/routes'
import { saveClient } from '../../../services/clients'

export default defineApi(routes.createClient, ({ actor, body }) => saveClient(actor!, body))
