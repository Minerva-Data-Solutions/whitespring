import { routes } from '../../../../contracts/routes'
import { quotePdf } from '../../../../services/accounting/quote-actions'

export default defineApi(routes.getQuotePdf, async ({ event, actor, params }) => {
  const pdf = await quotePdf(actor!, params.id)
  return pdf.stored ? sendStoredFile(event, pdf) : sendBytes(event, pdf.bytes, pdf.name, 'application/pdf')
})
