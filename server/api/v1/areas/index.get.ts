import { routes } from '../../../contracts/routes'
import { listAreas } from '../../../services/areas'

export default defineApi(routes.listAreas, ({ actor }) => listAreas(actor!))
