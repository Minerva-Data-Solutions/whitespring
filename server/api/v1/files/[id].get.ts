import { routes } from '../../../contracts/routes'
import { internalFile } from '../../../services/deliverables'

export default defineApi(routes.downloadFile, async ({ event, actor, params, query }) => {
  const file = await internalFile(actor!, params.id)
  return query.view ? sendInlineFile(event, file) : sendStoredFile(event, file)
})
