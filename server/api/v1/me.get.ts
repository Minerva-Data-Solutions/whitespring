import { eq } from 'drizzle-orm'
import { getDb } from '../../database'
import { user } from '../../database/schema'

export default defineActorHandler(async (_e, actor) => {
  const [u] = await getDb().select({ id: user.id, name: user.name, email: user.email }).from(user).where(eq(user.id, actor.userId))
  return { ...u!, role: actor.role, canViewFinance: actor.canViewFinance, canPublish: actor.canPublish, canEditOthersTime: actor.canEditOthersTime }
})
