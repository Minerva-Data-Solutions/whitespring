import { routes } from '../../../../../contracts/routes'
import { portalConversations } from '../../../../../services/portal'

export default defineApi(routes.portalConversations, ({ actor, params }) => portalConversations(actor!, params.id))
