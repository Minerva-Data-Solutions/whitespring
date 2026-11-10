import { routes } from '../../../../../contracts/routes'
import { linkDocumentTask } from '../../../../../services/client-documents'

export default defineApi(routes.linkDocumentTask, ({ actor, params }) => linkDocumentTask(actor!, params.id, params.taskId))
