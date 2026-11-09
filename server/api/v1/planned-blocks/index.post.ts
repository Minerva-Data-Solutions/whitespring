import { routes } from '../../../contracts/routes'
import { createBlock } from '../../../services/planning'

export default defineApi(routes.createBlock, ({ actor, body }) => createBlock(actor!, body))
