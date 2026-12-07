import { routes } from '../../../contracts/routes'
import { bulkUpdateTasks } from '../../../services/tasks'

export default defineApi(routes.bulkUpdateTasks, ({ actor, body, key }) => bulkUpdateTasks(actor!, body, key))
