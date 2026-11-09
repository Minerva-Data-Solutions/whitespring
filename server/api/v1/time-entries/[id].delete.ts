import { routes } from '../../../contracts/routes'
import { deleteEntry } from '../../../services/time'

export default defineApi(routes.deleteEntry, async ({ actor, params, query }) => {
  await deleteEntry(actor!, params.id, query.reason)
  return { ok: true }
})
