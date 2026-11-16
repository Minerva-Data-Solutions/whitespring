import { routes } from '../../../contracts/routes'
import { updateRule } from '../../../services/automations/rules'

export default defineApi(routes.updateAutomation, ({ actor, params, body }) => updateRule(actor!, params.id, body))
