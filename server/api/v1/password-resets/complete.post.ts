import { routes } from '../../../contracts/routes'
import { completePasswordReset } from '../../../services/password-reset'

export default defineApi(routes.completePasswordReset, ({ event, body }) => {
  rateLimit(event, 'password-reset', 10, 15 * 60 * 1000)
  return completePasswordReset(body.token, body.password)
})
