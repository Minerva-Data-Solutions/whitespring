import { routes } from '../../../contracts/routes'
import { deleteInvoice } from '../../../services/accounting/invoices'

export default defineApi(routes.deleteInvoice, async ({ actor, params, query }) => {
  await deleteInvoice(actor!, params.id, query.version)
  return { ok: true }
})
