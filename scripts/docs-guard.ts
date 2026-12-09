// Docs guard (v0.36.2): a change must never empty or cut a document by accident. In 1486815 a script that added rows to
// docs/verification.md wrote back only its first 21 lines of 956, and nothing noticed until the release.
// It compares every tracked document of the working tree (committed or not) with the base, `main` by default:
//   bun run check:docs                 against the merge base with origin/main (or main)
//   bun scripts/docs-guard.ts <base> [<head>]   between two commits (a pull request: its base and its head)
// A document that disappears, or that loses at least 40 % of its lines and at least 30 lines, fails. A cut on purpose
// is named in DOCS_GUARD_ALLOW (comma-separated paths), and the commit says why.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'

/** The documents the guard watches: the product's truth and plans, and the instructions for agents. */
export const isGuardedDoc = (path: string) => /^(docs|product)\/.+\.md$/.test(path) || ['AGENTS.md', 'README.md', 'CLAUDE.md'].includes(path) || /^\.agent\/skills\/.+\.md$/.test(path)

export interface DocChange { path: string, before: number, after: number | null }
export const SHRINK_RATIO = 0.4
export const SHRINK_LINES = 30

/** The changes that look like an accident: gone, or cut by at least 40 % and 30 lines. Lines counted as `\n`-separated. */
export function suspiciousDocChanges(changes: DocChange[], allow: readonly string[] = []) {
  return changes.filter(c => !allow.includes(c.path) && (c.after === null || (c.before - c.after >= SHRINK_LINES && (c.before - c.after) / c.before >= SHRINK_RATIO)))
}

export const lineCount = (text: string) => (text === '' ? 0 : text.split('\n').length - (text.endsWith('\n') ? 1 : 0))

const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })

/** The default base: where this branch left main (or the last commit, on main itself). Null when there is no git or no main. */
export function defaultBase(): string | null {
  for (const ref of ['origin/main', 'main']) {
    try { return git('merge-base', 'HEAD', ref).trim() }
    catch { /* try the next one */ }
  }
  return null
}

/** Every guarded document that changed from `base` to `head` (the working tree when absent), with its line counts. */
export function docChanges(base: string, head?: string): DocChange[] {
  const out: DocChange[] = []
  const lines = (path: string) => (head ? lineCount(git('show', `${head}:${path}`)) : existsSync(path) ? lineCount(readFileSync(path, 'utf8')) : null)
  for (const row of git('diff', '--name-status', '-M', base, ...(head ? [head] : []), '--').split('\n').filter(Boolean)) {
    const [status, from, to] = row.split('\t') as [string, string, string | undefined]
    if (!isGuardedDoc(from) || status.startsWith('A')) continue
    const before = lineCount(git('show', `${base}:${from}`))
    if (status.startsWith('D')) out.push({ path: from, before, after: null })
    else {
      const path = to ?? from
      const after = lines(path)
      out.push({ path: status.startsWith('R') ? `${from} → ${path}` : path, before, after })
    }
  }
  return out
}

export const allowedFromEnv = () => (process.env.DOCS_GUARD_ALLOW ?? '').split(',').map(s => s.trim()).filter(Boolean)

export const describeChange = (c: DocChange) => (c.after === null ? `${c.path}: removed (${c.before} lines)` : `${c.path}: ${c.before} → ${c.after} lines`)

if (process.argv[1]?.endsWith('docs-guard.ts')) {
  const base = process.argv[2] ?? defaultBase()
  if (!base) {
    console.error('docs-guard: no base to compare with (no git, or no main / origin/main)')
    process.exit(2)
  }
  const head = process.argv[3]
  const bad = suspiciousDocChanges(docChanges(base, head), allowedFromEnv())
  if (bad.length) {
    console.error(`docs-guard: these documents lost most of their text against ${base.slice(0, 7)}:\n${bad.map(c => `  ${describeChange(c)}`).join('\n')}\nIf it is on purpose, run again with DOCS_GUARD_ALLOW=<path,…> and say why in the commit.`)
    process.exit(1)
  }
  console.log(`docs-guard: no document emptied or cut against ${base.slice(0, 7)}`)
}
