import { routes } from '../../../../../../contracts/routes'
import { portalReadConversation } from '../../../../../../services/portal'

export default defineApi(routes.portalReadConversation, ({ actor, params }) => portalReadConversation(actor!, params.type, params.id))
