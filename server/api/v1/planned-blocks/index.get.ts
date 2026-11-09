import { routes } from '../../../contracts/routes'
import { listBlocks } from '../../../services/planning'

export default defineApi(routes.listBlocks, ({ actor, query }) => listBlocks(actor!, query))
