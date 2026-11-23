import { routes } from '../../../../../contracts/routes'
import { closeLinesCsv } from '../../../../../services/month-close'

export default defineApi(routes.exportMonthCloseLines, async ({ event, actor, params }) => sendFile(event, await closeLinesCsv(actor!, params.id), 'text/csv; charset=utf-8', 'month-close-lines.csv'))
