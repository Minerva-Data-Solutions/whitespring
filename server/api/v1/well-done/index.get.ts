import { routes } from '../../../contracts/routes'
import { listMyCards } from '../../../services/well-done/cards'

export default defineApi(routes.listWellDone, ({ actor, query }) => listMyCards(actor!, query))
