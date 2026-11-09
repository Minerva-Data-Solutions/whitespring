import { routes } from '../../../../contracts/routes'
import { publishUpdate } from '../../../../services/updates'

export default defineApi(routes.publishUpdate, ({ actor, params, body }) => publishUpdate(actor!, params.id, body.version))
