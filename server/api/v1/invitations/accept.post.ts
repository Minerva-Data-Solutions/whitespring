import { z } from 'zod'
import { acceptInvitation } from '../../../services/invitations'

const Body = z.object({
  token: z.string().min(10).max(200),
  name: z.string().trim().min(1).max(120),
  email: z.email().optional(),
  password: z.string().min(10).max(128),
})

export default defineEventHandler(async (event) => {
  rateLimit(event, 'invitation', 20, 15 * 60 * 1000)
  const { email } = await acceptInvitation(await readValidatedBody(event, Body.parse))
  return { email }
})
