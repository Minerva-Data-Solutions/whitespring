import { routes } from '../../../../contracts/routes'
import { listSteps } from '../../../../services/pipeline/next-steps'

export default defineApi(routes.listClientNextSteps, ({ actor, params, query }) => listSteps(actor!, { clientId: params.id, status: query.status }))
