import { routes } from '../../../contracts/routes'
import { projectsCsv } from '../../../services/exports'

export default defineApi(routes.exportProjects, async ({ event, actor }) => sendFile(event, await projectsCsv(actor!), 'text/csv; charset=utf-8', 'projects.csv'))
