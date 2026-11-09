import { routes } from '../../../../../contracts/routes'
import { createUpdate } from '../../../../../services/updates'

export default defineApi(routes.createUpdate, ({ actor, params, body, key }) => createUpdate(actor!, params.id, body, key))
