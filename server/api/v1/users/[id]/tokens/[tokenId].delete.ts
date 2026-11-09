import { routes } from '../../../../../contracts/routes'
import { revokeUserToken } from '../../../../../services/access/tokens'

export default defineApi(routes.revokeUserToken, ({ actor, params }) => revokeUserToken(actor!, params.id, params.tokenId))
