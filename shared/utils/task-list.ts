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

/**
 * The words of a title search: split on spaces, except one escaped with `\` (`Fase\ 2` is one word, as on v1). A `\`
 * escapes the character after it, itself included: in `a\\ b` the space is not escaped.
 */
export function searchWords(q: string): string[] {
  const words: string[] = []
  let word = ''
  const cs = Array.from(q)
  for (let i = 0; i < cs.length; i++) {
    const c = cs[i]!
    if (c === '\\' && i + 1 < cs.length) word += c + cs[++i]
    else if (/\s/u.test(c)) { if (word) words.push(word); word = '' }
    else word += c
  }
  if (word) words.push(word)
  return words
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
type Token = '%' | '_' | { c: string }
/** A word as PostgreSQL's LIKE reads it once wrapped in `%…%`: a last lone `\` escapes that closing `%`. */
function tokens(word: string): Token[] {
  const cs = Array.from(word)
  const out: Token[] = ['%']
  for (let i = 0; i < cs.length; i++) {
    const c = cs[i]!
    if (c !== '\\') out.push(c === '%' || c === '_' ? c : { c })
    else if (i + 1 < cs.length) out.push({ c: cs[++i]! })
    else return [...out, { c: '%' }] // `foo\` + `%`: a literal `%`, and nothing may follow it
  }
  return [...out, '%']
}
/** LIKE over code points (as PostgreSQL counts characters), greedy with one backtrack point: at most text × pattern. */
function like(text: string[], p: Token[]): boolean {
  let ti = 0, pi = 0, star = -1, mark = 0
  while (ti < text.length) {
    const k = p[pi]
    if (k === '%') { star = ++pi; mark = ti; continue }
    if (k !== undefined && (k === '_' || k.c === text[ti])) { ti++; pi++; continue }
    if (star < 0) return false
    pi = star
    ti = ++mark
  }
  while (p[pi] === '%') pi++
  return pi === p.length
}
/**
 * The browser's twin of the server's title search (`containsWords`, server/services/text-match.ts), for a list filtered
 * on the page: every word somewhere in the title, ignoring accents and case; `%` is any text, `_` any one character and
 * `\` takes the next character as it is — so a project's task list finds what its board does. No regular expressions:
 * the cost is bounded by the title's and the word's length whatever is typed.
 */
export function titleMatcher(q: string): (title: string) => boolean {
  const words = searchWords(fold(q)).map(tokens)
  return (title) => {
    const text = Array.from(fold(title))
    return words.every(w => like(text, w))
  }
}
