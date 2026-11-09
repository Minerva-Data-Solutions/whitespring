import { routes } from '../../../contracts/routes'
import { createInvitation } from '../../../services/invitations'

export default defineApi(routes.createInvitation, ({ actor, body }) => createInvitation(actor!, body))
