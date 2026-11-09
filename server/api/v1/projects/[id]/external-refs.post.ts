import { routes } from '../../../../contracts/routes'
import { addExternalRef } from '../../../../services/projects'

export default defineApi(routes.addProjectRef, ({ actor, params, body }) => addExternalRef(actor!, 'project', params.id, body))
