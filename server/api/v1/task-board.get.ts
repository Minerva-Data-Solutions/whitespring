import { routes } from '../../contracts/routes'
import { taskBoard } from '../../services/task-board'

export default defineApi(routes.getTaskBoard, ({ actor, query }) => taskBoard(actor!, { ...query, mine: query.mine === 'true' }))
