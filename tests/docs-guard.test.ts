// v0.36.2: no change empties or cuts a document by accident (1486815 left docs/verification.md with 21 of its 956 lines).
// The rule is in scripts/docs-guard.ts; `bun run check:docs` runs the same check from the command line.
import { describe, expect, it } from 'vitest'
import { allowedFromEnv, defaultBase, describeChange, docChanges, isGuardedDoc, lineCount, suspiciousDocChanges } from '../scripts/docs-guard'

describe('docs guard', () => {
  it('flags a document cut by at least 40 % and 30 lines, or removed; lets edits, small files and named cuts through', () => {
    const changes = [
      { path: 'docs/verification.md', before: 956, after: 21 }, // the accident
      { path: 'docs/roadmap.md', before: 120, after: 100 }, // an ordinary edit
      { path: 'docs/decisions.md', before: 60, after: 31 }, // 48 % but 29 lines: below the floor
      { path: 'product/v0.1.0/changelog.md', before: 80, after: 40 }, // 50 % and 40 lines
      { path: 'docs/old.md', before: 10, after: null }, // removed
    ]
    expect(suspiciousDocChanges(changes).map(c => c.path)).toEqual(['docs/verification.md', 'product/v0.1.0/changelog.md', 'docs/old.md'])
    expect(suspiciousDocChanges(changes, ['docs/verification.md', 'docs/old.md']).map(c => c.path)).toEqual(['product/v0.1.0/changelog.md'])
    expect(describeChange(changes[0]!)).toBe('docs/verification.md: 956 → 21 lines')
    expect(describeChange(changes[4]!)).toBe('docs/old.md: removed (10 lines)')
  })

  it('watches the docs, product, agent instructions and skills; not the code', () => {
    expect(['docs/verification.md', 'product/specs/themes.md', 'AGENTS.md', 'README.md', '.agent/skills/ship/SKILL.md'].every(isGuardedDoc)).toBe(true)
    expect(['app/assets/css/main.css', 'docs/screenshots/a.png', 'notes.md', 'server/pdf/invoice.typ'].some(isGuardedDoc)).toBe(false)
    expect([lineCount(''), lineCount('a'), lineCount('a\n'), lineCount('a\nb\n')]).toEqual([0, 1, 1, 2])
  })

  it('this checkout cuts no document against main (DOCS_GUARD_ALLOW names a cut on purpose)', (ctx) => {
    const base = defaultBase()
    if (!base) return ctx.skip()
    expect(suspiciousDocChanges(docChanges(base), allowedFromEnv()).map(describeChange)).toEqual([])
  })
})
