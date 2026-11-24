import { routes } from '../../../contracts/routes'
import { deleteSchedule } from '../../../services/capacity/availability'

export default defineApi(routes.deleteWorkSchedule, ({ actor, params }) => deleteSchedule(actor!, params.id))
