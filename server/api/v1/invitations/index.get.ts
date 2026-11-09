import { routes } from '../../../contracts/routes'
import { listPendingInvitations } from '../../../services/invitations'

export default defineApi(routes.listInvitations, ({ actor }) => listPendingInvitations(actor!))
