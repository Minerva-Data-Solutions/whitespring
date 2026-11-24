import { routes } from '../../../contracts/routes'
import { updateAbsence } from '../../../services/capacity/availability'

export default defineApi(routes.updateAbsence, ({ actor, params, body }) => updateAbsence(actor!, params.id, body))
