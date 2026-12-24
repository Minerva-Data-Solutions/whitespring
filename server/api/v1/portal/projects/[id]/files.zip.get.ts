import { routes } from '../../../../../contracts/routes'
import { portalFilesArchive } from '../../../../../services/portal'

export default defineApi(routes.portalFilesZip, async ({ event, actor, params }) => sendZip(event, await portalFilesArchive(actor!, params.id)))
