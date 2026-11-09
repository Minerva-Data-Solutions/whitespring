import { z } from 'zod'
import { requireActor } from '../../../services/access/actor'
import { createInvitation } from '../../../services/invitations'

const Body = z.object({ email: z.email().nullish(), role: z.enum(['admin', 'member']) })

export default defineEventHandler(async (event) => {
  const actor = await requireActor(event)
  return createInvitation(actor, await readValidatedBody(event, Body.parse))
})
