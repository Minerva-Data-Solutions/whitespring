import { routes } from '../../../../../../contracts/routes'
import { revokeClientInvitation } from '../../../../../../services/client-access'

export default defineApi(routes.revokeClientInvitation, ({ actor, params }) => revokeClientInvitation(actor!, params.id, params.invitationId))
