import { routes } from '../../../contracts/routes'
import { switchTimer } from '../../../services/time'

export default defineApi(routes.switchTimer, ({ actor, body, key }) => switchTimer(actor!, body.taskId, key))
