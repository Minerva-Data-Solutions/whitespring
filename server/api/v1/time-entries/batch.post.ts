import { routes } from '../../../contracts/routes'
import { addWorkedTime } from '../../../services/time'

export default defineApi(routes.addWorkedTime, ({ actor, body, key }) => addWorkedTime(actor!, body, key))
