import { routes } from '../../../contracts/routes'
import { updateTask } from '../../../services/tasks'

export default defineApi(routes.updateTask, ({ actor, params, body: { version, ...patch } }) => updateTask(actor!, params.id, version, patch))
