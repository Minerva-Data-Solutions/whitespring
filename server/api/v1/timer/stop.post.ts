import { routes } from '../../../contracts/routes'
import { stopTimer } from '../../../services/time'

// Pause and stop are the same operation: close the open session. Resume = start on the last task.
export default defineApi(routes.stopTimer, ({ actor, key }) => stopTimer(actor!, key))
