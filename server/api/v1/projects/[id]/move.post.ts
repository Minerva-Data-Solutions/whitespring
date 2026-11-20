import { routes } from '../../../../contracts/routes'
import { moveProject } from '../../../../services/project-move'

export default defineApi(routes.moveProject, ({ actor, params, body, key }) => moveProject(actor!, params.id, body, key))
