import { routes } from '../../../contracts/routes'
import { listTasks } from '../../../services/tasks'

export default defineApi(routes.listTasks, ({ actor, query }) => listTasks(actor!, query))
