import { eq } from 'drizzle-orm'
import { routes } from '../../contracts/routes'
import { getDb } from '../../database'
import { user } from '../../database/schema'

export default defineApi(routes.me, async ({ actor }) => {
  const [u] = await getDb().select({ id: user.id, name: user.name, email: user.email }).from(user).where(eq(user.id, actor!.userId))
  return { ...u!, role: actor!.role, kind: actor!.kind, canViewFinance: actor!.canViewFinance, canPublish: actor!.canPublish, canEditOthersTime: actor!.canEditOthersTime }
})
