import { routes } from '../../../contracts/routes'
import { getProposal } from '../../../services/proposals'

export default defineApi(routes.getProposal, ({ actor, params }) => getProposal(actor!, params.id))
