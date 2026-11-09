import { routes } from '../../../contracts/routes'
import { revokeInvitation } from '../../../services/invitations'

export default defineApi(routes.revokeInvitation, async ({ actor, params }) => {
  await revokeInvitation(actor!, params.id)
  return { ok: true }
})
