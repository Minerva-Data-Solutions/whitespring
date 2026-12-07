import { routes } from '../../../../../contracts/routes'
import { getProjectHealth } from '../../../../../services/health/check'

export default defineApi(routes.getProjectHealth, ({ actor, params }) => getProjectHealth(actor!, params.id))
