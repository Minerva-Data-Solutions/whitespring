import { z } from 'zod'
import { createTasksFromLines } from '../../../../../services/tasks'

const Body = z.object({ lines: z.array(z.string().max(1000)).min(1).max(500) })
export default defineActorHandler(async (event, actor) => {
  const { lines } = await readValidatedBody(event, Body.parse)
  return createTasksFromLines(actor, id.parse(getRouterParam(event, 'id')), lines, idempotencyKey(event))
})
