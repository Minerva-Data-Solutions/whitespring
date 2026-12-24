import { describe, expect, it } from 'vitest'
import { draftKey, keptTicks, preselectedDrafts, stateOf } from '../shared/utils/portal-drafts'

const draft = (id: string, extra: { mine?: boolean, revision?: number, newerPublished?: number | null } = {}) => ({ kind: 'update', id, revision: 1, mine: true, ...extra })
const about = (kind: 'info' | 'contact', text: string, authorName: string, revision: number) => ({ kind, id: 'project', title: '', text, authorName, revision, mine: authorName === 'Ana' })
const [a, b, c] = [draft('a'), draft('b', { mine: false }), draft('c')]
const ticked = (...drafts: Parameters<typeof stateOf>[0][]) => new Map(drafts.map(d => [draftKey(d), stateOf(d)]))

describe('U1 the ticks of the publication review', () => {
  it('a review starts with your only draft ticked, never a colleague\'s nor one that can no longer be published', () => {
    expect(preselectedDrafts([a])).toEqual([a])
    expect(preselectedDrafts([b])).toEqual([])
    expect(preselectedDrafts([a, c])).toEqual([])
    expect(preselectedDrafts([draft('old', { newerPublished: 2 })])).toEqual([])
  })

  it('while the review goes on, what was ticked stays and nothing new is ticked', () => {
    expect(keptTicks([a, b, c], ticked(a, b))).toEqual({ kept: ticked(a, b), moved: [] })
    // One was discarded, and the only one left is not ticked for anybody.
    expect(keptTicks([c], ticked(a, b)).kept.size).toBe(0)
    expect(keptTicks([a, c], new Map()).kept.size).toBe(0)
  })

  it('a ticked draft that can no longer be published loses its tick', () => {
    expect(keptTicks([draft('a', { newerPublished: 3 })], ticked(a)).kept.size).toBe(0)
  })
})

describe('H2 a tick holds for what was looked at', () => {
  it('a draft somebody else changed loses it and is named; the one this person saved keeps it', () => {
    const [mine, theirs] = [draft('a', { revision: 2 }), draft('b', { revision: 2 })]
    expect(keptTicks([mine, theirs], ticked(a, b), d => d.id === 'a')).toEqual({ kept: ticked(mine), moved: [draftKey(b)] })
  })

  it('a colleague\'s change on top of what this person has just saved is not taken for theirs', () => {
    const own = () => true
    expect(keptTicks([draft('a', { revision: 3 })], ticked(a), own)).toEqual({ kept: new Map(), moved: [draftKey(a)] })
    const before = about('info', 'La botiga', 'Ana', 3)
    expect(keptTicks([about('info', 'La botiga nova', 'Ana', 4)], ticked(before), own).moved).toEqual([])
    expect(keptTicks([about('info', 'Una altra', 'Marc', 5)], ticked(before), own).moved).toEqual(['info:project'])
  })

  it('the project\'s sentence, discarded and written again by a colleague, does not inherit it', () => {
    const before = about('info', 'La botiga', 'Ana', 3)
    expect(keptTicks([about('info', 'Una altra', 'Marc', 5)], ticked(before))).toEqual({ kept: new Map(), moved: ['info:project'] })
    expect(keptTicks([about('info', 'La botiga', 'Marc', 5)], ticked(before)).moved).toEqual(['info:project'])
  })

  it('changing the contact, which shares its counter with the sentence, does not take the sentence\'s', () => {
    expect(keptTicks([about('info', 'La botiga', 'Ana', 4)], ticked(about('info', 'La botiga', 'Ana', 3))).moved).toEqual([])
  })
})
