import { routes } from '../../../../contracts/routes'
import { revokeGrant } from '../../../../services/oauth'

export default defineApi(routes.revokeOAuthGrant, ({ actor, params }) => revokeGrant(actor!, params.id))
