import { routes } from '../../../../contracts/routes'
import { rejectProposal } from '../../../../services/proposals'

export default defineApi(routes.rejectProposal, ({ actor, params, body }) => rejectProposal(actor!, params.id, body))
