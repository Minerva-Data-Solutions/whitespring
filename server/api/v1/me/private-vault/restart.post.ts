import { routes } from '../../../../contracts/routes'
import { restartVault } from '../../../../services/well-done/private-notes'

export default defineApi(routes.restartPrivateVault, ({ event, actor, body }) => {
  rateLimit(event, 'private-vault', 10, 60_000)
  return restartVault(actor!, body)
})
