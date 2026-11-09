import { routes } from '../../../../../contracts/routes'
import { createTasksFromLines } from '../../../../../services/tasks'

export default defineApi(routes.createTasksFromLines, ({ actor, params, body, key }) => createTasksFromLines(actor!, params.id, body.lines, key))
