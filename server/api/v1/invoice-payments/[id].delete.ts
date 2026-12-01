import { routes } from '../../../contracts/routes'
import { deleteInvoicePayment } from '../../../services/accounting/payments'

export default defineApi(routes.deleteInvoicePayment, async ({ actor, params }) => {
  await deleteInvoicePayment(actor!, params.id)
  return { ok: true }
})
