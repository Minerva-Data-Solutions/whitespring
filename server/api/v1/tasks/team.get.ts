import { routes } from '../../../contracts/routes'
import { getTaskTeam } from '../../../services/task-team'

export default defineApi(routes.getTaskTeam, ({ actor, query }) => getTaskTeam(actor!, { issues: query.issues }))
