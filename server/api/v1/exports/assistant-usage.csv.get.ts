import { routes } from '../../../contracts/routes'
import { usageCsv } from '../../../services/assistant/usage'

export default defineApi(routes.exportAssistantUsage, async ({ event, actor, query }) => {
  const { month, csv } = await usageCsv(actor!, query.month)
  return sendFile(event, csv, 'text/csv; charset=utf-8', `assistant-usage-${month}.csv`)
})
