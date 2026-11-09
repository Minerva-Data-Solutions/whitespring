import { routes } from '../../../contracts/routes'
import { acceptInvitation } from '../../../services/invitations'

export default defineApi(routes.acceptInvitation, async ({ event, body }) => {
  rateLimit(event, 'invitation', 20, 15 * 60 * 1000)
  const { email } = await acceptInvitation(body)
  return { email }
})
