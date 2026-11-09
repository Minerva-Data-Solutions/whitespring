import { z } from 'zod'
import { deleteEntry } from '../../../services/time'

export default defineActorHandler(async (event, actor) => {
  const { reason } = await getValidatedQuery(event, z.object({ reason: z.string().max(500).optional() }).parse)
  await deleteEntry(actor, id.parse(getRouterParam(event, 'id')), reason)
  return { ok: true }
})
