import { routes } from '../../../../contracts/routes'
import { createProjectLink } from '../../../../services/portal/links'

export default defineApi(routes.createProjectLink, ({ actor, params, body, key }) => createProjectLink(actor!, params.id, body, key))
