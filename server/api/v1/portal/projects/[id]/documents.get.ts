import { routes } from '../../../../../contracts/routes'
import { portalDocuments } from '../../../../../services/portal'

export default defineApi(routes.portalDocuments, ({ actor, params }) => portalDocuments(actor!, params.id))
