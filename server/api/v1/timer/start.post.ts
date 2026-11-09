import { z } from 'zod'
import { startTimer } from '../../../services/time'

export default defineActorHandler(async (event, actor) => {
  const { taskId } = await readValidatedBody(event, z.object({ taskId: id }).parse)
  return startTimer(actor, taskId, idempotencyKey(event))
})
