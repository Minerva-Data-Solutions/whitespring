import { routes } from '../../../contracts/routes'
import { expenseRegister, expenseRegisterCsv } from '../../../services/accounting/expense-exports'

export default defineApi(routes.exportExpenseRegister, async ({ event, actor, query }) => {
  const { format, ...q } = query
  const rows = await expenseRegister(actor!, q)
  return format === 'json' ? rows : sendFile(event, expenseRegisterCsv(rows), 'text/csv; charset=utf-8', `expense-register-${q.from ?? 'start'}-${q.to ?? 'end'}.csv`)
})
