import { routes } from '../../../contracts/routes'
import { listUsers } from '../../../services/users'

export default defineApi(routes.listUsers, ({ actor, query }) => listUsers(actor!, query))
