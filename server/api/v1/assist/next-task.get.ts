import { routes } from '../../../contracts/routes'
import { nextTask } from '../../../services/assist/next-task'

export default defineApi(routes.nextTask, ({ actor, query }) => nextTask(actor!, query))
