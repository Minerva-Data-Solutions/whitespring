import { routes } from '../../../contracts/routes'
import { requestPasswordReset } from '../../../services/password-reset'

export default defineApi(routes.requestPasswordReset, ({ event, body }) => {
  rateLimit(event, 'password-reset', 10, 15 * 60 * 1000)
  return requestPasswordReset(body.email)
})
