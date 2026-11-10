import { routes } from '../../../../contracts/routes'
import { copyBlock } from '../../../../services/planning'

export default defineApi(routes.copyBlock, ({ actor, params, body, key }) => copyBlock(actor!, params.id, body.days, key))
