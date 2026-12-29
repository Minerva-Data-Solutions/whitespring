import { routes } from '../../../../contracts/routes'
import { placeCard } from '../../../../services/well-done/cards'

export default defineApi(routes.placeWellDone, ({ actor, params, body }) => placeCard(actor!, params.id, body))
