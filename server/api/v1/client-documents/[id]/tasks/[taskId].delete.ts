import { routes } from '../../../../../contracts/routes'
import { unlinkDocumentTask } from '../../../../../services/client-documents'

export default defineApi(routes.unlinkDocumentTask, ({ actor, params }) => unlinkDocumentTask(actor!, params.id, params.taskId))
