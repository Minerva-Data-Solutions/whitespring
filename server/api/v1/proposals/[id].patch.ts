import { routes } from '../../../contracts/routes'
import { editProposal } from '../../../services/proposals'

export default defineApi(routes.editProposal, ({ actor, params, body }) => editProposal(actor!, params.id, body))
