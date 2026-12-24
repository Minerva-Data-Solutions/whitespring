import { routes } from '../../../../../contracts/routes'
import { portalDocumentFile } from '../../../../../services/portal'

export default defineApi(routes.portalDocumentFile, async ({ event, actor, params, query }) => {
  const file = await portalDocumentFile(actor!, params.id)
  return query.view ? sendInlineFile(event, file) : sendStoredFile(event, file)
})
