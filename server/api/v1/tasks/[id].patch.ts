import { updateTask } from '../../../services/tasks'

const Body = TaskBody.partial().extend(version.shape)
export default defineActorHandler(async (event, actor) => {
  const { version: v, ...patch } = await readValidatedBody(event, Body.parse)
  return updateTask(actor, id.parse(getRouterParam(event, 'id')), v, patch)
})
