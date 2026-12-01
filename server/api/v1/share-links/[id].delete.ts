import { routes } from '../../../contracts/routes'
import { revokeShareLink } from '../../../services/accounting/share-links'

export default defineApi(routes.revokeShareLink, async ({ actor, params }) => {
  await revokeShareLink(actor!, params.id)
  return { ok: true }
})
