import { routes } from '../../../../contracts/routes'
import { moveRemaining } from '../../../../services/planning'

export default defineApi(routes.moveRemainingBlock, ({ actor, params, body, key }) => moveRemaining(actor!, params.id, body, key))
