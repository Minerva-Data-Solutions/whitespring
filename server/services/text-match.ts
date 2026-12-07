// Matching names and titles ignoring accents and case (keyboard-first, v0.33.0): `immutable_unaccent` comes from
// migration 0051. Wildcards in the query are literal.
import { and, sql, type SQLWrapper } from 'drizzle-orm'

export const pattern = (q: string) => `%${q.replace(/[\\%_]/g, c => `\\${c}`)}%`
/** `column` contains `like` (an escaped pattern), ignoring accents and case. */
export const matches = (column: SQLWrapper, like: string) => sql`immutable_unaccent(${column}) ilike immutable_unaccent(${like})`
/**
 * Every word of `q` is somewhere in `column`, ignoring accents and case (wildcards literal): the task list, board and
 * CSV filter titles like the project's task list, so `formulari validacio` finds «Formulari de contacte amb validació».
 */
export function containsWords(column: SQLWrapper, q: string | undefined) {
  const words = (q ?? '').trim().split(/\s+/).filter(Boolean)
  return words.length ? and(...words.map(w => matches(column, pattern(w)))) : undefined
}
