import { routes } from '../../../../contracts/routes'
import { copyVersion } from '../../../../services/deliverables'

export default defineApi(routes.copyVersion, ({ actor, params }) => copyVersion(actor!, params.id))
