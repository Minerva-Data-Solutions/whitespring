import { routes } from '../../../../../contracts/routes'
import { closeDetailCsv } from '../../../../../services/month-close'

export default defineApi(routes.exportMonthCloseDetail, async ({ event, actor, params }) => sendFile(event, await closeDetailCsv(actor!, params.id), 'text/csv; charset=utf-8', 'month-close-detail.csv'))
