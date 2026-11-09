import { routes } from '../../../contracts/routes'
import { createArea } from '../../../services/areas'

export default defineApi(routes.createArea, ({ actor, body }) => createArea(actor!, body))
