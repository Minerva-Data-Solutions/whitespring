import { routes } from '../../../../contracts/routes'
import { updateProjectLink } from '../../../../services/portal/links'

export default defineApi(routes.updateProjectLink, ({ actor, params, body }) => updateProjectLink(actor!, params.id, body))
