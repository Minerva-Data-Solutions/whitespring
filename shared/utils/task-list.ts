/** The most rows GET /tasks gives, and the rows of each GET /tasks/page the lists read (the rest: «Carrega'n més»). */
export const TASK_LIST_LIMIT = 500

/**
 * Pages read one after another, as one list: a task that moved behind the cursor between two reads (its due date
 * changed) comes twice, and only its newer copy stays, where the newer page puts it.
 */
export function joinPages<R extends { id: string }>(rows: readonly R[], newer: readonly R[]): R[] {
  const again = new Set(newer.map(x => x.id))
  return [...rows.filter(x => !again.has(x.id)), ...newer]
}

/** The words of a title search: split on spaces, except one escaped with `\` (`Fase\ 2` is one word, as on v1). */
export const searchWords = (q: string) => q.trim().split(/(?<!\\)\s+/).filter(Boolean)

const fold = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const literal = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/**
 * The browser's twin of the server's title search (`containsWords`, server/services/text-match.ts), for a list filtered
 * on the page: every word somewhere in the title, ignoring accents and case; `%` is any text, `_` any one character and
 * `\` takes the next character as it is — so a project's task list finds what its board does.
 */
export function titleMatcher(q: string): (title: string) => boolean {
  const words = searchWords(fold(q)).map(w => new RegExp(w.replace(/\\(.)|([%_])|([.*+?^${}()|[\]\\])/gs,
    (_, kept?: string, wild?: string, meta?: string) => kept !== undefined ? literal(kept) : wild ? (wild === '%' ? '.*' : '.') : `\\${meta}`), 's'))
  return (title) => { const t = fold(title); return words.every(r => r.test(t)) }
}
