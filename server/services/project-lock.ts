// One project's chain and payment plan change one transaction at a time (v0.37.0): setting a dependency reads the whole
// chain to refuse a cycle, and closing a task counts the open ones to make a payment ready. Without this, two
// transactions could each read the other's row as it was and both commit (a cycle, or a payment that never gets ready).
// Taken before the task row is written, so every writer locks in the same order. Re-entrant inside one transaction.
import { sql } from 'drizzle-orm'
import type { DbOrTx } from '../database'

export async function lockProjectChain(tx: DbOrTx, projectId: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`project-chain:${projectId}`}))`)
}
