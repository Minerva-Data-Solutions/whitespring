import { routes } from '../../../contracts/routes'
import { peekInvitation } from '../../../services/invitations'

export default defineApi(routes.peekInvitation, ({ event, body }) => {
  rateLimit(event, 'invitation', 20, 15 * 60 * 1000)
  return peekInvitation(body.token)
})
