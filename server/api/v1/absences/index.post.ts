import { routes } from '../../../contracts/routes'
import { createAbsence } from '../../../services/capacity/availability'

export default defineApi(routes.createAbsence, ({ actor, body, key }) => createAbsence(actor!, body, key))
