import { routes } from '../../../contracts/routes'
import { internalFile } from '../../../services/deliverables'

export default defineApi(routes.downloadFile, async ({ event, actor, params }) => sendStoredFile(event, await internalFile(actor!, params.id)))
