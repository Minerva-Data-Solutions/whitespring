import { routes } from '../../../contracts/routes'
import { getCard } from '../../../services/well-done/cards'

export default defineApi(routes.getWellDone, ({ actor, params }) => getCard(actor!, params.id))
