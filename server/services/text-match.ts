// Matching names and titles ignoring accents and case (keyboard-first, v0.33.0): `immutable_unaccent` comes from
// migration 0051. Wildcards in the query are literal.
import { and, sql, type SQLWrapper } from 'drizzle-orm'
import { searchWords } from '../../shared/utils/task-list'

export const pattern = (q: string) => `%${q.replace(/[\\%_]/g, c => `\\${c}`)}%`
/** `column` contains `like` (an escaped pattern), ignoring accents and case. */
export const matches = (column: SQLWrapper, like: string) => sql`immutable_unaccent(${column}) ilike immutable_unaccent(${like})`
/**
 * Every word of `q` is somewhere in `column`, ignoring accents and case: the task list, board and CSV filter titles
 * like the project's task list, so `formulari validacio` finds «Formulari de contacte amb validació». Unlike the
 * palette's search, `%` and `_` keep the meaning `q` always had on GET /tasks and GET /task-board (any text, any one
 * character), and `\ ` keeps a space inside a word: a word only ever widens what the whole phrase found, never narrows
 * it (`Fase_2` still finds «Fase 2»). The project's task list filters on the page with `titleMatcher`, its twin.
 */
export function containsWords(column: SQLWrapper, q: string | undefined) {
  const words = searchWords(q ?? '')
  return words.length ? and(...words.map(w => matches(column, `%${w}%`))) : undefined
}
