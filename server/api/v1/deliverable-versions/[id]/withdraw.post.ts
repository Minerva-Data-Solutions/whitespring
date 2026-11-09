import { routes } from '../../../../contracts/routes'
import { withdrawVersion } from '../../../../services/deliverables'

export default defineApi(routes.withdrawVersion, ({ actor, params }) => withdrawVersion(actor!, params.id))
