import { routes } from '../../../../contracts/routes'
import { listProjectCards } from '../../../../services/well-done/cards'

export default defineApi(routes.listProjectWellDone, ({ actor, params, query }) => listProjectCards(actor!, params.id, query))
