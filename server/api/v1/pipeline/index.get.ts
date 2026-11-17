import { routes } from '../../../contracts/routes'
import { getBoard } from '../../../services/pipeline/board'

export default defineApi(routes.getPipeline, ({ actor, query }) => getBoard(actor!, query))
