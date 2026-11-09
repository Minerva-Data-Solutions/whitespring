import { routes } from '../../../../../../contracts/routes'
import { inviteClientUser } from '../../../../../../services/client-access'

// Returns the invitation token once.
export default defineApi(routes.inviteClientUser, ({ actor, params, body }) => inviteClientUser(actor!, params.id, body))
