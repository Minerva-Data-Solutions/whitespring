import { routes } from '../../../contracts/routes'
import { deleteHoliday } from '../../../services/capacity/availability'

export default defineApi(routes.deleteHoliday, ({ actor, params }) => deleteHoliday(actor!, params.id))
