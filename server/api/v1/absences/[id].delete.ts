import { routes } from '../../../contracts/routes'
import { deleteAbsence } from '../../../services/capacity/availability'

export default defineApi(routes.deleteAbsence, ({ actor, params }) => deleteAbsence(actor!, params.id))
