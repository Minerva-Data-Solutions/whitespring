import { routes } from '../../../../contracts/routes'
import { portalProjects } from '../../../../services/portal'

export default defineApi(routes.portalProjects, ({ actor }) => portalProjects(actor!))
