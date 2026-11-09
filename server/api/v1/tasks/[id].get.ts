import { getTask } from '../../../services/tasks'

export default defineActorHandler((event, actor) => getTask(actor, id.parse(getRouterParam(event, 'id'))))
