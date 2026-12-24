import { routes } from '../../../../../contracts/routes'
import { getProjectPortal } from '../../../../../services/portal/overview'

export default defineApi(routes.getProjectPortal, ({ actor, params }) => getProjectPortal(actor!, params.id))
