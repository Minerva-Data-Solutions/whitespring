import { routes } from '../../../contracts/routes'
import { startTimer } from '../../../services/time'

export default defineApi(routes.startTimer, ({ actor, body, key }) => startTimer(actor!, body.taskId, key))
