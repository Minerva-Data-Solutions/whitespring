import { routes } from '../../../contracts/routes'
import { listAccountingClients } from '../../../services/accounting/clients'

export default defineApi(routes.listAccountingClients, ({ actor, query }) => listAccountingClients(actor!, query))
