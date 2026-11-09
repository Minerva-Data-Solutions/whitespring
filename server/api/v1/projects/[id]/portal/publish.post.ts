import { routes } from '../../../../../contracts/routes'
import { publishProjectInfo } from '../../../../../services/publishing'

export default defineApi(routes.publishProjectInfo, ({ actor, params, body }) => publishProjectInfo(actor!, params.id, body.version))
