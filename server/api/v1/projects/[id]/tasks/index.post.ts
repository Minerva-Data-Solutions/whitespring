import { routes } from '../../../../../contracts/routes'
import { createTask } from '../../../../../services/tasks'

export default defineApi(routes.createTask, ({ actor, params, body }) => createTask(actor!, params.id, body))
