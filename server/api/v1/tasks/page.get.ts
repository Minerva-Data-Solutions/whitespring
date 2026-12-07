import { routes } from '../../../contracts/routes'
import { listTaskPage } from '../../../services/tasks'

export default defineApi(routes.listTasksPage, ({ actor, query }) => listTaskPage(actor!, query))
