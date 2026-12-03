import { routes } from '../../../contracts/routes'
import { assetScheduleCsv, assetScheduleExport } from '../../../services/accounting/asset-exports'

export default defineApi(routes.exportAssetSchedule, async ({ event, actor, query }) => {
  const { format, ...q } = query
  const rows = await assetScheduleExport(actor!, q)
  return format === 'json' ? rows : sendFile(event, assetScheduleCsv(rows), 'text/csv; charset=utf-8', `asset-schedule-${q.from}-${q.to}.csv`)
})
