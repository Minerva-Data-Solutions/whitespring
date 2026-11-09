import { z } from 'zod'
import { updateEntry } from '../../../services/time'

const Body = z.object({
  taskId: id, startedAt: instant, endedAt: instant.nullable(), note: optText(2000), billable: z.boolean(), reason: z.string().trim().max(500),
}).partial()
export default defineActorHandler(async (event, actor) =>
  updateEntry(actor, id.parse(getRouterParam(event, 'id')), await readValidatedBody(event, Body.parse)))
