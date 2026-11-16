import { routes } from '../../../../contracts/routes'
import { testRule } from '../../../../services/automations/rules'

export default defineApi(routes.testAutomation, ({ actor, params, body }) => testRule(actor!, params.id, body))
