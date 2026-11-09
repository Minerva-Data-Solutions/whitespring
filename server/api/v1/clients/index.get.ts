import { routes } from '../../../contracts/routes'
import { listClients } from '../../../services/clients'

export default defineApi(routes.listClients, ({ actor, query }) => listClients(actor!, query))
