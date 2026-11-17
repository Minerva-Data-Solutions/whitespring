import { routes } from '../../../../contracts/routes'
import { moveStage } from '../../../../services/pipeline/board'

export default defineApi(routes.moveClientStage, ({ actor, params, body }) => moveStage(actor!, params.id, body))
