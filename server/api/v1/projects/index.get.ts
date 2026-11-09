import { routes } from '../../../contracts/routes'
import { listProjects } from '../../../services/projects'

export default defineApi(routes.listProjects, ({ actor, query }) => listProjects(actor!, query))
