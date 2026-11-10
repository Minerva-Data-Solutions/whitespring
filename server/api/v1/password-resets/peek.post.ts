import { routes } from '../../../contracts/routes'
import { peekPasswordReset } from '../../../services/password-reset'

export default defineApi(routes.peekPasswordReset, ({ event, body }) => {
  rateLimit(event, 'password-reset', 10, 15 * 60 * 1000)
  return peekPasswordReset(body.token)
})
