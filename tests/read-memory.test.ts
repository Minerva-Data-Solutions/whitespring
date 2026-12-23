// v0.46.0: what the app remembers of the API while its window is open (app/utils/read-memory.ts).
import { describe, expect, it, vi } from 'vitest'
import { createReadMemory, type ReadPage, type ReadSpec } from '../app/utils/read-memory'
import { moveBetween } from '../app/utils/columns'

const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222'
const project = (id: string): ReadPage => ({ name: 'projects-id', path: `/projects/${id}`, params: [id] })
const page: ReadPage = { name: 'tasks', path: '/tasks', params: [] }
const spec: ReadSpec = { url: '/api/v1/tasks', query: {} }

function setup() {
  let clock = 0
  let server = 'one'
  const memory = createReadMemory({ now: () => clock, freshMs: 3000 })
  const load = vi.fn(async (s: ReadSpec) => ({ said: server, url: s.url }))
  const onNewer = vi.fn()
  const open = (s = spec, p = page) => memory.read(s, load, { page: p, opening: true, onNewer })
  return { memory, load, onNewer, open, wait: (ms: number) => { clock += ms }, answer: (v: string) => { server = v }, settle: () => new Promise(r => setTimeout(r)) }
}

describe('read memory (v0.46.0)', () => {
  it('opening a page again answers from memory and asks the server behind it, saying so only when it changed', async () => {
    const { open, load, onNewer, wait, answer, settle, memory } = setup()
    expect(await open()).toMatchObject({ said: 'one' })
    wait(10_000)
    expect(await open()).toMatchObject({ said: 'one' })
    await settle()
    expect(load).toHaveBeenCalledTimes(2)
    expect(onNewer).not.toHaveBeenCalled() // the same answer: nothing to draw again
    wait(10_000)
    answer('two')
    expect(await open()).toMatchObject({ said: 'one' })
    await settle()
    expect(onNewer).toHaveBeenCalledOnce()
    expect(memory.latest(spec)?.value).toMatchObject({ said: 'two' })
  })

  it('a moment later it does not even ask', async () => {
    const { open, load, wait } = setup()
    await open()
    wait(1000)
    await open()
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('never shows what was read before this person\'s last change, nor a read that crossed it on the way', async () => {
    const { open, wait, answer, memory, load } = setup()
    await open()
    wait(1)
    memory.wrote()
    answer('mine')
    expect(await open()).toMatchObject({ said: 'mine' })
    // A read that leaves before the change and lands after it is not kept.
    memory.wrote()
    let land = (_: unknown) => {}
    wait(1)
    const crossing = memory.read(spec, () => new Promise((r) => { land = r }), { page, opening: false, onNewer: () => {} })
    wait(1)
    memory.wrote()
    land({ said: 'before' })
    await crossing
    wait(1)
    answer('after')
    expect(await open()).toMatchObject({ said: 'after' })
    expect(load).toHaveBeenCalledTimes(3)
  })

  it('a refresh always waits for the server', async () => {
    const { open, answer, memory, load } = setup()
    await open()
    answer('two')
    expect(await memory.read(spec, load, { page, opening: false, onNewer: () => {} })).toMatchObject({ said: 'two' })
  })

  it('pointing at a page asks what it asked last time, and the press shares that request', async () => {
    const { open, load, wait, memory, answer } = setup()
    await open()
    wait(5000)
    memory.wrote()
    wait(1)
    answer('two')
    memory.warm(page)
    expect(await open()).toMatchObject({ said: 'two' })
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('a record never opened is asked what another of its kind was, with its own id', async () => {
    const { open, load, memory, settle } = setup()
    const of = (id: string): ReadSpec => ({ url: `/api/v1/projects/${id}`, query: { projectId: id } })
    await open(of(A), project(A))
    memory.warm(project(B))
    await settle()
    expect(load).toHaveBeenLastCalledWith(of(B))
    expect(await open(of(B), project(B))).toMatchObject({ url: `/api/v1/projects/${B}` })
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('what is no longer allowed is asked again in the open, so the page says it', async () => {
    const { open, onNewer, wait, memory, load, settle } = setup()
    await open()
    wait(10_000)
    load.mockRejectedValueOnce(Object.assign(new Error('gone'), { statusCode: 403 }))
    await open()
    await settle()
    expect(onNewer).toHaveBeenCalledOnce()
    expect(memory.latest(spec)).toBeNull()
  })

  it('hands out copies: a page that edits its rows does not edit the memory; and it empties', async () => {
    const { open, memory, load, wait } = setup()
    const first = await open() as { said: string }
    first.said = 'edited here'
    expect(await open()).toMatchObject({ said: 'one' })
    memory.clear()
    wait(1)
    await open()
    expect(load).toHaveBeenCalledTimes(2)
  })
})

describe('moveBetween', () => {
  type Col = { key: string, items: { id: string, at: string }[], count: number }
  const at = { key: (c: Col) => c.key, items: (c: Col) => c.items, with: (c: Col, items: Col['items']) => ({ ...c, items, count: c.count + items.length - c.items.length }) }
  const board: Col[] = [{ key: 'a', items: [{ id: '1', at: 'a' }, { id: '2', at: 'a' }], count: 9 }, { key: 'b', items: [{ id: '3', at: 'b' }], count: 1 }]
  it('takes the card to the top of the other column and moves the counts with it', () => {
    expect(moveBetween(board, at, '1', 'b', { at: 'b' })).toEqual([{ key: 'a', items: [{ id: '2', at: 'a' }], count: 8 }, { key: 'b', items: [{ id: '1', at: 'b' }, { id: '3', at: 'b' }], count: 2 }])
    expect(moveBetween(board, at, 'x', 'b', {})).toEqual(board)
    expect(moveBetween(board, at, '1', 'gone', {})).toEqual(board) // a column not on screen: nothing disappears
  })
})
