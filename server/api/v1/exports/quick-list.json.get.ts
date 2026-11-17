import { routes } from '../../../contracts/routes'
import { quickListExport } from '../../../services/quick-list/export'

export default defineApi(routes.exportQuickList, async ({ event, actor }) => {
  const doc = await quickListExport(actor!)
  return sendFile(event, JSON.stringify(doc, null, 2), 'application/json; charset=utf-8', `llista-rapida-${doc.exportedAt.slice(0, 10)}.json`)
})
