import { routes } from '../../../../contracts/routes'
import { withdrawCard } from '../../../../services/well-done/cards'

export default defineApi(routes.withdrawWellDone, ({ actor, params, body }) => withdrawCard(actor!, params.id, body))
