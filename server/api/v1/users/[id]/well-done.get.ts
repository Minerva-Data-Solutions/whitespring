import { routes } from '../../../../contracts/routes'
import { listTreeCards } from '../../../../services/well-done/cards'

export default defineApi(routes.listUserWellDone, ({ actor, params, query }) => listTreeCards(actor!, params.id, query))
