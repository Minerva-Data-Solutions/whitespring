import { routes } from '../../../contracts/routes'
import { revokeFeed } from '../../../services/calendar'

export default defineApi(routes.revokeFeed, async ({ actor }) => {
  await revokeFeed(actor!)
  return { ok: true }
})
