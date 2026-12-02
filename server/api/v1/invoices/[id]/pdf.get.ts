import { routes } from '../../../../contracts/routes'
import { invoicePdf } from '../../../../services/accounting/pdf'

export default defineApi(routes.getInvoicePdf, async ({ event, actor, params }) => {
  const pdf = await invoicePdf(actor!, params.id)
  return pdf.stored ? sendStoredFile(event, pdf) : sendBytes(event, pdf.bytes, pdf.name, 'application/pdf')
})
