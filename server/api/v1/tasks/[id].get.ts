import { routes } from '../../../contracts/routes'
import { getTask } from '../../../services/tasks'

export default defineApi(routes.getTask, ({ actor, params }) => getTask(actor!, params.id))
