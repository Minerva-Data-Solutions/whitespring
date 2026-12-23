import { routes } from '../../../contracts/routes'
import { listTeamTrees } from '../../../services/work-tree'

export default defineApi(routes.listTeamTrees, ({ actor }) => listTeamTrees(actor!))
