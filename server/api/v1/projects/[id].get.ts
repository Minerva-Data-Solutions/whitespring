import { routes } from '../../../contracts/routes'
import { getProject } from '../../../services/projects'

// With the reader's health (level and main reason), the same one the projects list shows.
export default defineApi(routes.getProject, ({ actor, params }) => getProject(actor!, params.id, { health: true }))
