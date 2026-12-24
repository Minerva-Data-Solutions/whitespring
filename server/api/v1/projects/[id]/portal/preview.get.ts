import { routes } from '../../../../../contracts/routes'
import { previewProjectPortal } from '../../../../../services/portal/preview'

export default defineApi(routes.previewProjectPortal, ({ actor, params, query }) => previewProjectPortal(actor!, params.id, query))
