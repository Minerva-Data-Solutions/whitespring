import { routes } from '../../../contracts/routes'
import { updateProject } from '../../../services/projects'

export default defineApi(routes.updateProject, ({ actor, params, body: { version, ...patch } }) => updateProject(actor!, params.id, version, patch))
