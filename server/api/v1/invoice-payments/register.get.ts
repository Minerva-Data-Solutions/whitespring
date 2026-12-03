import { routes } from '../../../contracts/routes'
import { paymentRegister, paymentRegisterCsv } from '../../../services/accounting/sales-exports'

export default defineApi(routes.exportPaymentRegister, async ({ event, actor, query }) => {
  const { format, ...q } = query
  const register = await paymentRegister(actor!, q)
  return format === 'json' ? register : sendFile(event, paymentRegisterCsv(register), 'text/csv; charset=utf-8', `payment-register-${q.from}-${q.to}.csv`)
})
