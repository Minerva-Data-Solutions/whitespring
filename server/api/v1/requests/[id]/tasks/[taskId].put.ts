import { routes } from '../../../../../contracts/routes'
import { linkRequestTask } from '../../../../../services/client-requests'

export default defineApi(routes.linkRequestTask, ({ actor, params }) => linkRequestTask(actor!, params.id, params.taskId))
