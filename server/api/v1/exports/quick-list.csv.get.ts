import { routes } from '../../../contracts/routes'
import { quickListCsv } from '../../../services/quick-list/export'

export default defineApi(routes.exportQuickListCsv, async ({ event, actor }) => sendFile(event, await quickListCsv(actor!), 'text/csv; charset=utf-8', 'llista-rapida.csv'))
