import { requireActor } from '../../../services/access/actor'
import { revokeInvitation } from '../../../services/invitations'

export default defineEventHandler(async (event) => {
  await revokeInvitation(await requireActor(event), getRouterParam(event, 'id')!)
  return { ok: true }
})
