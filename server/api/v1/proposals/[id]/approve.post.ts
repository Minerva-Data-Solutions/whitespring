import { routes } from '../../../../contracts/routes'
import { approveProposal } from '../../../../services/proposals'

export default defineApi(routes.approveProposal, ({ actor, params, body }) => approveProposal(actor!, params.id, body, httpExecutor))
