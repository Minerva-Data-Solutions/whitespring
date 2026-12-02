import { routes } from '../../../contracts/routes'
import { deleteQuote } from '../../../services/accounting/quotes'

export default defineApi(routes.deleteQuote, async ({ actor, params, query }) => {
  await deleteQuote(actor!, params.id, query.version)
  return { ok: true }
})
