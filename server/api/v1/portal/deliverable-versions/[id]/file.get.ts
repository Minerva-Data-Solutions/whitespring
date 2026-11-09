import { routes } from '../../../../../contracts/routes'
import { portalVersionFile } from '../../../../../services/portal'

export default defineApi(routes.portalVersionFile, async ({ event, actor, params }) => sendStoredFile(event, await portalVersionFile(actor!, params.id)))
