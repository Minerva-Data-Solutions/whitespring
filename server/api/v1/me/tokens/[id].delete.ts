import { routes } from '../../../../contracts/routes'
import { revokeOwnToken } from '../../../../services/access/tokens'

export default defineApi(routes.revokeOwnToken, ({ actor, params }) => revokeOwnToken(actor!, params.id))
