import { routes } from '../../../../contracts/routes'
import { setRuleStatus } from '../../../../services/automations/rules'

export default defineApi(routes.archiveAutomation, ({ actor, params, body }) => setRuleStatus(actor!, params.id, body.version, 'archived'))
