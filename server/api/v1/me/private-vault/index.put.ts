import { routes } from '../../../../contracts/routes'
import { saveVault } from '../../../../services/well-done/private-notes'

export default defineApi(routes.savePrivateVault, ({ event, actor, body }) => {
  // It checks a password: no faster to try than signing in.
  rateLimit(event, 'private-vault', 10, 60_000)
  return saveVault(actor!, body)
})
