import { routes } from '../../../contracts/routes'
import { getProject } from '../../../services/projects'

export default defineApi(routes.getProject, ({ actor, params }) => getProject(actor!, params.id))
