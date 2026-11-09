import { z } from 'zod'
import { switchTimer } from '../../../services/time'

export default defineActorHandler(async (event, actor) => {
  const { taskId } = await readValidatedBody(event, z.object({ taskId: id }).parse)
  return switchTimer(actor, taskId, idempotencyKey(event))
})
