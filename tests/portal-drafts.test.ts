import { describe, expect, it } from 'vitest'
import { draftKey, keptTicks, preselectedDrafts } from '../shared/utils/portal-drafts'

const draft = (id: string, extra: { mine?: boolean, newerPublished?: number | null } = {}) => ({ kind: 'update', id, mine: true, ...extra })
const [a, b, c] = [draft('a'), draft('b', { mine: false }), draft('c')]

describe('U1 the ticks of the publication review', () => {
  it('a review starts with your only draft ticked, never a colleague\'s nor one that can no longer be published', () => {
    expect(preselectedDrafts([a])).toEqual([draftKey(a)])
    expect(preselectedDrafts([b])).toEqual([])
    expect(preselectedDrafts([a, c])).toEqual([])
    expect(preselectedDrafts([draft('old', { newerPublished: 2 })])).toEqual([])
  })

  it('while the review goes on, what was ticked stays and nothing new is ticked', () => {
    const ticked = new Set([draftKey(a), draftKey(b)])
    expect(keptTicks([a, b, c], ticked)).toEqual([draftKey(a), draftKey(b)])
    // One was discarded, and the only one left is not ticked for anybody.
    expect(keptTicks([c], ticked)).toEqual([])
    expect(keptTicks([a, c], new Set())).toEqual([])
  })

  it('a ticked draft that can no longer be published loses its tick', () => {
    expect(keptTicks([draft('a', { newerPublished: 3 })], new Set([draftKey(a)]))).toEqual([])
  })
})
