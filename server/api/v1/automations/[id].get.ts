import { routes } from '../../../contracts/routes'
import { getRule } from '../../../services/automations/rules'

export default defineApi(routes.getAutomation, ({ actor, params }) => getRule(actor!, params.id))
