import { routes } from '../../../contracts/routes'
import { listEntries } from '../../../services/time'

export default defineApi(routes.listEntries, ({ actor, query }) => listEntries(actor!, query))
