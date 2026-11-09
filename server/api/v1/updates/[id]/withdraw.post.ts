import { routes } from '../../../../contracts/routes'
import { withdrawUpdate } from '../../../../services/updates'

export default defineApi(routes.withdrawUpdate, ({ actor, params, body }) => withdrawUpdate(actor!, params.id, body.version))
