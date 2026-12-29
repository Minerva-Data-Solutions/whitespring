// Whose turn it is to be the card of the day: today's own if it was already chosen, so it stays all day; then one never
// shown, the oldest first; then the one shown longest ago. The same rule inside the database and between two found there.
import { sql } from 'drizzle-orm'
import type { PgColumn } from 'drizzle-orm/pg-core'

export const inTurn = ({ shownOn, createdAt }: { shownOn: PgColumn, createdAt: PgColumn }, today: string) =>
  [sql`${shownOn} is not distinct from ${today}::date desc`, sql`${shownOn} nulls first`, createdAt]

export type Turn = { shownOn: string | null, since: Date }
export function comesFirst(a: Turn, b: Turn, today: string) {
  const order = ({ shownOn, since }: Turn) => `${shownOn === today ? 0 : 1} ${shownOn ?? '0000-00-00'} ${since.toISOString()}`
  return order(a) <= order(b)
}
