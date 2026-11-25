import { routes } from '../../../../../contracts/routes'
import { confirmAction } from '../../../../../services/assistant/actions'
import { httpExecutor } from '../../../../../utils/proposal-executor'

export default defineApi(routes.confirmAssistantAction, ({ actor, params }) => confirmAction(actor!, params.id, httpExecutor))
