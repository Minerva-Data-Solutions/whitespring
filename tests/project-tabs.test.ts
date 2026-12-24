// Addresses of the project page that were already sent or saved keep landing on the screen that does that job now
// (client-portal «on va a parar», R17).
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { projectTab } from '../shared/utils/project-tabs'

const sources = (dir: string) => readdirSync(dir, { recursive: true, encoding: 'utf8' })
  .filter(f => /\.(ts|vue)$/.test(f)).map(f => readFileSync(join(dir, f), 'utf8')).join('\n')

describe('project page addresses', () => {
  it.each([
    ['updates', 'portal'], ['deliverables', 'portal'], ['requests', 'portal'], ['clientDocs', 'portal'], ['portalCard', 'portal'],
    ['portal', 'portal'], ['chain', 'chain'], ['tracking', 'tracking'], ['milestones', 'milestones'], ['settings', 'settings'],
    ['summary', 'tracking'], ['budget', 'tracking'], ['list', 'tasks'], ['details', 'settings'],
  ])('R17: ?tab=%s opens %s', (name, view) => {
    expect(projectTab(name)).toBe(view)
  })

  it('R17: an unknown name is no view', () => {
    expect(projectTab('toString')).toBeNull()
    expect(projectTab('nothing')).toBeNull()
  })

  it('R17: every tab a notice, mail or screen links to on a project exists', () => {
    const linked = [...`${sources('server')}\n${sources('app')}`.matchAll(/\/projects\/\$\{[^}]+\}\?tab=(\w+)/g)].map(m => m[1]!)
    expect(linked).toContain('portal')
    expect(linked.filter(name => !projectTab(name))).toEqual([])
  })

  it('R17: the addresses of one request, for the team and for the client, are still pages', () => {
    expect(existsSync('app/pages/requests/[id].vue')).toBe(true)
    expect(existsSync('app/pages/requests/index.vue')).toBe(true)
    expect(existsSync('app/pages/portal/requests/[id].vue')).toBe(true)
  })
})
