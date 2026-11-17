import { routes } from '../../../contracts/routes'
import { listSteps } from '../../../services/pipeline/next-steps'

export default defineApi(routes.listNextSteps, ({ actor, query }) => listSteps(actor!, query))
