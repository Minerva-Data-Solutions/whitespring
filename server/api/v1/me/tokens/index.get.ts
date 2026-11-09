import { routes } from '../../../../contracts/routes'
import { listOwnTokens } from '../../../../services/access/tokens'

export default defineApi(routes.listOwnTokens, ({ actor }) => listOwnTokens(actor!))
