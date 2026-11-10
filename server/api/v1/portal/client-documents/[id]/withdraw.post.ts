import { routes } from '../../../../../contracts/routes'
import { portalWithdrawDocument } from '../../../../../services/portal'

export default defineApi(routes.portalWithdrawDocument, ({ actor, params }) => portalWithdrawDocument(actor!, params.id))
