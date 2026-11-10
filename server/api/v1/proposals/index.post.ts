import { routes } from '../../../contracts/routes'
import { createProposal } from '../../../services/proposals'

export default defineApi(routes.createProposal, ({ actor, body, key }) => createProposal(actor!, body, key))
