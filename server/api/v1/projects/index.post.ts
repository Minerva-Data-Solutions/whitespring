import { routes } from '../../../contracts/routes'
import { createProject } from '../../../services/projects'

export default defineApi(routes.createProject, ({ actor, body }) => createProject(actor!, body))
