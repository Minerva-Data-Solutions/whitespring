import { routes } from '../../../contracts/routes'
import { listRules } from '../../../services/automations/rules'

export default defineApi(routes.listAutomations, ({ actor, query }) => listRules(actor!, query))
