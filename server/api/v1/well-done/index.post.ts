import { routes } from '../../../contracts/routes'
import { createCard } from '../../../services/well-done/cards'

export default defineApi(routes.createWellDone, ({ actor, body, key }) => createCard(actor!, body, key))
