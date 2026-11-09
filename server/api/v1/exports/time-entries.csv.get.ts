import { routes } from '../../../contracts/routes'
import { timeEntriesCsv } from '../../../services/exports'

export default defineApi(routes.exportEntries, async ({ event, actor, query }) => sendFile(event, await timeEntriesCsv(actor!, query), 'text/csv; charset=utf-8', 'time-entries.csv'))
