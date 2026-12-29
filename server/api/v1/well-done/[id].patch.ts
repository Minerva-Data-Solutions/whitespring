import { routes } from '../../../contracts/routes'
import { updateCard } from '../../../services/well-done/cards'

export default defineApi(routes.updateWellDone, ({ actor, params, body }) => updateCard(actor!, params.id, body))
