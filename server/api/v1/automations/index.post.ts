import { routes } from '../../../contracts/routes'
import { createRule } from '../../../services/automations/rules'

export default defineApi(routes.createAutomation, ({ actor, body, key }) => createRule(actor!, body, key))
