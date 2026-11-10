import { routes } from '../../../../../contracts/routes'
import { portalDocumentFile } from '../../../../../services/portal'

export default defineApi(routes.portalDocumentFile, async ({ event, actor, params }) => sendStoredFile(event, await portalDocumentFile(actor!, params.id)))
