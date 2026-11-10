import { routes } from '../../../../../contracts/routes'
import { setBilling } from '../../../../../services/hourly'

export default defineApi(routes.setBilling, ({ actor, params, body }) => setBilling(actor!, params.id, body))
