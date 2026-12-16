import { routes } from '../../../contracts/routes'
import { getWorkTree } from '../../../services/work-tree'

export default defineApi(routes.myWorkTree, ({ actor }) => getWorkTree(actor!))
