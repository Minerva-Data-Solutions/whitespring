import { routes } from '../../../../../contracts/routes'
import { unlinkRequestTask } from '../../../../../services/client-requests'

export default defineApi(routes.unlinkRequestTask, ({ actor, params }) => unlinkRequestTask(actor!, params.id, params.taskId))
