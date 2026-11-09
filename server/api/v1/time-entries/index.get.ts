import { z } from 'zod'
import { listEntries } from '../../../services/time'

const Q = z.object({
  userId: z.string().optional(), from: instant.optional(), to: instant.optional(), projectId: id.optional(),
  needsReview: z.enum(['true', 'false']).optional().transform(v => v === 'true'),
})
export default defineActorHandler(async (event, actor) => listEntries(actor, await getValidatedQuery(event, Q.parse)))
