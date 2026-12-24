import { routes } from '../../../../contracts/routes'
import { updateClientAsk } from '../../../../services/portal/asks'

export default defineApi(routes.updateClientAsk, ({ actor, params, body }) => updateClientAsk(actor!, params.id, body))
