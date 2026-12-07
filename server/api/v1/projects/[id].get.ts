import { routes } from '../../../contracts/routes'
import { getProject } from '../../../services/projects'

// `health=true`: with the reader's health (level and main reason), the same one the projects list shows. Only on
// request: reading it evaluates the project, and most readers (the task sheet's milestones) do not show it.
export default defineApi(routes.getProject, ({ actor, params, query }) => getProject(actor!, params.id, { health: query.health === 'true' }))
