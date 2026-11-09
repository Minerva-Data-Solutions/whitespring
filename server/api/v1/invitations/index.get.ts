import { requireActor } from '../../../services/access/actor'
import { listPendingInvitations } from '../../../services/invitations'

export default defineEventHandler(async event => listPendingInvitations(await requireActor(event)))
