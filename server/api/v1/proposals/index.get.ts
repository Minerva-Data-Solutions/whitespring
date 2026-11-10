import { routes } from '../../../contracts/routes'
import { listProposals } from '../../../services/proposals'

export default defineApi(routes.listProposals, ({ actor, query }) => listProposals(actor!, query))
