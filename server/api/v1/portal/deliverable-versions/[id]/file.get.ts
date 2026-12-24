import { routes } from '../../../../../contracts/routes'
import { portalVersionFile } from '../../../../../services/portal'

export default defineApi(routes.portalVersionFile, async ({ event, actor, params, query }) => {
  const file = await portalVersionFile(actor!, params.id)
  return query.view ? sendInlineFile(event, file) : sendStoredFile(event, file)
})
