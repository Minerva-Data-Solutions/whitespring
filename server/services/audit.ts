import type { DbOrTx } from '../database'
import { auditEvents } from '../database/schema'

/** Append-only business trace. `changes` must already be redacted (no tokens, no private text). */
export async function audit(db: DbOrTx, actorId: string | null, action: string, resourceType: string, resourceId: string, changes?: Record<string, unknown>) {
  await db.insert(auditEvents).values({ actorId, action, resourceType, resourceId, changes: changes ?? null })
}
