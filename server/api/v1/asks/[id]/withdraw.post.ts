import { routes } from '../../../../contracts/routes'
import { withdrawClientAsk } from '../../../../services/portal/asks'

export default defineApi(routes.withdrawClientAsk, ({ actor, params }) => withdrawClientAsk(actor!, params.id))
