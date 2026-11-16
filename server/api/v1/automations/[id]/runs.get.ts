import { routes } from '../../../../contracts/routes'
import { listRuns } from '../../../../services/automations/rules'

export default defineApi(routes.listAutomationRuns, ({ actor, params, query }) => listRuns(actor!, params.id, query))
