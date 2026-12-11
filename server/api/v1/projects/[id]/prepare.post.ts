import { routes } from '../../../../contracts/routes'
import { prepareProject } from '../../../../services/chain'

export default defineApi(routes.prepareProject, ({ actor, params, body, key }) => prepareProject(actor!, params.id, body, key))
