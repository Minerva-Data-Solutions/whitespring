import { routes } from '../../../../contracts/routes'
import { addExternalRef } from '../../../../services/projects'

export default defineApi(routes.addClientRef, ({ actor, params, body }) => addExternalRef(actor!, 'client', params.id, body))
