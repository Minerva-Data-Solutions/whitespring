import { routes } from '../../../../../contracts/routes'
import { accountMovementsCsv, listAccountMovements } from '../../../../../services/accounting/treasury'

export default defineApi(routes.exportAccountMovements, async ({ event, actor, params, query }) => {
  const { format, ...q } = query
  const list = await listAccountMovements(actor!, params.id, q)
  return format === 'json' ? list : sendFile(event, accountMovementsCsv(list), 'text/csv; charset=utf-8', `account-movements-${list.from}-${list.to}.csv`)
})
