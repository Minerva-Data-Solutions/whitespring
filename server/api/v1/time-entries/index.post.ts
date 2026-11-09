import { z } from 'zod'
import { createEntry } from '../../../services/time'

const Body = z.object({
  userId: z.string().optional(), taskId: id, startedAt: instant, endedAt: instant,
  note: optText(2000), billable: z.boolean().optional(), reason: z.string().trim().max(500).optional(),
})
export default defineActorHandler(async (event, actor) => createEntry(actor, await readValidatedBody(event, Body.parse)))
