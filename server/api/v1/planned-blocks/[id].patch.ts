import { routes } from '../../../contracts/routes'
import { updateBlock } from '../../../services/planning'

export default defineApi(routes.updateBlock, ({ actor, params, body: { version, ...patch } }) => updateBlock(actor!, params.id, version, patch))
