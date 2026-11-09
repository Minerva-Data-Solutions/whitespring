import { routes } from '../../../contracts/routes'
import { dataExport } from '../../../services/export-data'

export default defineApi(routes.exportData, async ({ event, actor }) => {
  const doc = await dataExport(actor!)
  return sendFile(event, JSON.stringify(doc, null, 2), 'application/json; charset=utf-8', `whitespring-export-${doc.exportedAt.slice(0, 10)}.json`)
})
