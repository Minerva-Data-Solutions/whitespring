// installable-app OR-3: when the app says «Sense connexió» and when it takes it back. The browser's own flag is not
// trusted alone (it says «online» on a network without internet): the server has to answer.
import { describe, expect, it } from 'vitest'
import { createConnectivity, RETRY_MS } from '../app/utils/connectivity'

function setup(answers: boolean[]) {
  const events: string[] = []
  const timers: { fn: () => void, ms: number, cancelled: boolean }[] = []
  let probes = 0
  const c = createConnectivity({
    probe: async () => { probes++; return answers.shift() ?? false },
    later: (fn, ms) => { const t = { fn, ms, cancelled: false }; timers.push(t); return () => { t.cancelled = true } },
    onLost: () => events.push('lost'),
    onRestored: () => events.push('restored'),
  })
  /** Runs the retry that is waiting, as the clock would. */
  const tick = async () => { const t = timers.filter(x => !x.cancelled).pop()!; t.cancelled = true; t.fn(); await c.settled() }
  return { c, events, timers, tick, probes: () => probes }
}

describe('connectivity (installable-app OR-3)', () => {
  it('the browser going offline shows it at once, and it stays until the server answers', async () => {
    const { c, events, timers, tick } = setup([false, false, true])
    c.lost()
    expect(c.offline).toBe(true)
    expect(events).toEqual(['lost'])
    await c.settled()
    expect(c.offline).toBe(true)
    expect(timers.at(-1)!.ms).toBe(RETRY_MS)
    await tick() // still nothing
    expect(c.offline).toBe(true)
    await tick() // the server answers
    expect(c.offline).toBe(false)
    expect(events).toEqual(['lost', 'restored'])
    expect(timers.every(t => t.cancelled)).toBe(true) // nothing keeps polling once it is back
  })

  it('a request that failed at the network only counts when the server does not answer either', async () => {
    const blocked = setup([true])
    blocked.c.suspect() // e.g. one address blocked by an extension: the server is there
    await blocked.c.settled()
    expect(blocked.c.offline).toBe(false)
    expect(blocked.events).toEqual([]) // no banner, and no «restored» that would reload the page in a loop

    const down = setup([false, true])
    down.c.suspect()
    await down.c.settled()
    expect(down.c.offline).toBe(true)
    expect(down.events).toEqual(['lost'])
    await down.tick()
    expect(down.events).toEqual(['lost', 'restored'])
  })

  it('the «online» event is checked, not believed: it clears nothing by itself and restores once', async () => {
    const { c, events } = setup([false, true, true])
    c.lost()
    await c.settled()
    void c.check() // «online» fired
    void c.check() // … and the tab became visible at the same moment
    await c.settled()
    expect(c.offline).toBe(false)
    expect(events).toEqual(['lost', 'restored'])
    await c.check() // «online» again while everything is fine: nothing to restore
    expect(events).toEqual(['lost', 'restored'])
  })

  it('many failures at once ask the server once', async () => {
    const { c, probes, events } = setup([false])
    c.suspect()
    c.suspect()
    c.lost()
    c.suspect()
    await c.settled()
    expect(probes()).toBe(1)
    expect(events).toEqual(['lost'])
  })
})
