import { routes } from '../../../../contracts/routes'
import { portalProject } from '../../../../services/portal'

export default defineApi(routes.portalProject, ({ actor, params }) => portalProject(actor!, params.id))
