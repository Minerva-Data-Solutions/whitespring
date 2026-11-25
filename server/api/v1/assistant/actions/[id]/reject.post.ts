import { routes } from '../../../../../contracts/routes'
import { rejectAction } from '../../../../../services/assistant/actions'

export default defineApi(routes.rejectAssistantAction, ({ actor, params }) => rejectAction(actor!, params.id))
