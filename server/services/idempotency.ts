import { and, eq } from 'drizzle-orm'
import { getDb, type Tx } from '../database'
import { idempotencyKeys } from '../database/schema'
import { fail } from './errors'

/**
 * Runs `fn` at most once per (user, key). A repeat returns the stored result. The key row is inserted in the same
 * transaction, so a concurrent duplicate waits on the unique index and then reads the committed result.
 */
export async function onceByKey<T>(userId: string, key: string | undefined, endpoint: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  const db = getDb()
  if (!key) return db.transaction(fn)
  if (key.length > 200) fail(400, 'invalid_idempotency_key')
  return db.transaction(async (tx) => {
    const inserted = await tx.insert(idempotencyKeys).values({ userId, key, endpoint }).onConflictDoNothing().returning({ key: idempotencyKeys.key })
    if (!inserted.length) {
      const [prev] = await tx.select().from(idempotencyKeys).where(and(eq(idempotencyKeys.userId, userId), eq(idempotencyKeys.key, key)))
      if (prev?.endpoint !== endpoint) fail(409, 'idempotency_key_reused')
      return prev.response as T
    }
    const result = await fn(tx)
    await tx.update(idempotencyKeys).set({ response: (result ?? null) as never }).where(and(eq(idempotencyKeys.userId, userId), eq(idempotencyKeys.key, key)))
    return result
  })
}
