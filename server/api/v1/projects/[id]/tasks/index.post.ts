import { createTask } from '../../../../../services/tasks'

export default defineActorHandler(async (event, actor) =>
  createTask(actor, id.parse(getRouterParam(event, 'id')), await readValidatedBody(event, TaskBody.parse)))
