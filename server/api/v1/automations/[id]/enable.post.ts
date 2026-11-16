import { routes } from '../../../../contracts/routes'
import { setRuleStatus } from '../../../../services/automations/rules'

export default defineApi(routes.enableAutomation, ({ actor, params, body }) => setRuleStatus(actor!, params.id, body.version, 'enabled'))
