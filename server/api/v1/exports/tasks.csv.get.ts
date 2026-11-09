import { routes } from '../../../contracts/routes'
import { tasksCsv } from '../../../services/exports'

export default defineApi(routes.exportTasks, async ({ event, actor, query }) => sendFile(event, await tasksCsv(actor!, query.projectId), 'text/csv; charset=utf-8', 'tasks.csv'))
