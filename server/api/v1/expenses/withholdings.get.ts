import { routes } from '../../../contracts/routes'
import { expenseWithholdings, expenseWithholdingsCsv } from '../../../services/accounting/expense-exports'

export default defineApi(routes.exportExpenseWithholdings, async ({ event, actor, query }) => {
  const { format, ...q } = query
  const rows = await expenseWithholdings(actor!, q)
  return format === 'json' ? rows : sendFile(event, expenseWithholdingsCsv(rows), 'text/csv; charset=utf-8', `expense-withholdings-${q.year}${q.quarter ? `-q${q.quarter}` : ''}.csv`)
})
