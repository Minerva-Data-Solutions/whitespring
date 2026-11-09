import { routes } from '../../../../../contracts/routes'
import { listUserTokens } from '../../../../../services/access/tokens'

export default defineApi(routes.listUserTokens, ({ actor, params }) => listUserTokens(actor!, params.id))
