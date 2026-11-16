import { routes } from '../../../../contracts/routes'
import { setRuleStatus } from '../../../../services/automations/rules'

export default defineApi(routes.disableAutomation, ({ actor, params, body }) => setRuleStatus(actor!, params.id, body.version, 'disabled'))
