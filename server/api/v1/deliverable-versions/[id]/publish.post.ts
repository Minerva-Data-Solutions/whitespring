import { routes } from '../../../../contracts/routes'
import { publishVersion } from '../../../../services/deliverables'

export default defineApi(routes.publishVersion, ({ actor, params, query }) => publishVersion(actor!, params.id, query.revision))
