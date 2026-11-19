import { routes } from '../../contracts/routes'
import { getMe } from '../../services/users'

export default defineApi(routes.me, ({ actor }) => getMe(actor!))
