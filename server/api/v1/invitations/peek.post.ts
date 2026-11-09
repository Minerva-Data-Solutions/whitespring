import { z } from 'zod'
import { peekInvitation } from '../../../services/invitations'

export default defineEventHandler(async (event) => {
  rateLimit(event, 'invitation', 20, 15 * 60 * 1000)
  const { token } = await readValidatedBody(event, z.object({ token: z.string().min(10).max(200) }).parse)
  return peekInvitation(token)
})
