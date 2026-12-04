import { routes } from '../../../contracts/routes'
import { previewBlock } from '../../../services/planning'

export default defineApi(routes.previewBlock, ({ actor, query }) => previewBlock(actor!, query))
