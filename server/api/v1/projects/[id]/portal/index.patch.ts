import { routes } from '../../../../../contracts/routes'
import { setProjectPortal } from '../../../../../services/publishing'

export default defineApi(routes.setProjectPortal, ({ actor, params, body }) => setProjectPortal(actor!, params.id, body))
