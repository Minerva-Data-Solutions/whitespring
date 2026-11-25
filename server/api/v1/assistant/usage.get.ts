import { routes } from '../../../contracts/routes'
import { listUsage } from '../../../services/assistant/usage'

export default defineApi(routes.assistantUsage, ({ actor, query }) => listUsage(actor!, query.month))
