import { routes } from '../../../contracts/routes'
import { updateArea } from '../../../services/areas'

export default defineApi(routes.updateArea, ({ actor, params, body }) => updateArea(actor!, params.id, body))
