import { routes } from '../../../../contracts/routes'
import { createClientAsk } from '../../../../services/portal/asks'

export default defineApi(routes.createClientAsk, ({ actor, params, body, key }) => createClientAsk(actor!, params.id, body, key))
