import { routes } from '../../../../contracts/routes'
import { listGrants } from '../../../../services/oauth'

export default defineApi(routes.listOAuthGrants, ({ actor }) => listGrants(actor!))
