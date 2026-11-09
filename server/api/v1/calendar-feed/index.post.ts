import { routes } from '../../../contracts/routes'
import { rotateFeed } from '../../../services/calendar'

// Returns the subscription URL once. It is a read credential: treat it like a password.
export default defineApi(routes.rotateFeed, async ({ actor }) => {
  const { token } = await rotateFeed(actor!)
  return { url: `${(process.env.APP_URL ?? '').replace(/\/$/, '')}/feeds/${token}.ics` }
})
