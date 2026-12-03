import { routes } from '../../../contracts/routes'
import { invoiceRegister, invoiceRegisterCsv } from '../../../services/accounting/sales-exports'

export default defineApi(routes.exportInvoiceRegister, async ({ event, actor, query }) => {
  const { format, ...q } = query
  const register = await invoiceRegister(actor!, q)
  return format === 'json' ? register : sendFile(event, invoiceRegisterCsv(register), 'text/csv; charset=utf-8', `invoice-register-${q.from}-${q.to}.csv`)
})
