import { z } from 'zod'
import { updateUser } from '../../../services/users'

const Body = z.object({
  role: z.enum(['admin', 'member']), canViewFinance: z.boolean(), canPublish: z.boolean(), canEditOthersTime: z.boolean(), active: z.boolean(),
}).partial()

export default defineActorHandler(async (event, actor) => {
  await updateUser(actor, getRouterParam(event, 'id')!, await readValidatedBody(event, Body.parse))
  return { ok: true }
})
