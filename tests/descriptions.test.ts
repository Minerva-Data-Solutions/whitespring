// v0.12.0 OR-1 (block-editor 02): description format and the server's Markdown. Descriptions saved before v0.12.0 are
// `plain` and render exactly as in v0.11.0 (a single newline is a line break); what is written from now on is
// `markdown` (CommonMark + GFM: a single newline is a space). Task lists render as disabled checkboxes everywhere.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { projects, tasks } from '../server/database/schema'
import { createArea } from '../server/services/areas'
import { renderDescription, renderMarkdown } from '../server/services/markdown'
import { createProject, getProject, updateProject } from '../server/services/projects'
import { convertItem, createItem } from '../server/services/quick-list/items'
import { createBlock } from '../server/services/planning'
import { createEntry, startTimer } from '../server/services/time'
import { createTask, getTask, updateTask } from '../server/services/tasks'
import { expectFail } from './helpers'
import { makeUser, resetDb } from './helpers'

beforeEach(resetDb)

// What v0.11.0 returned for typical descriptions (markdown-it, breaks: true, no images, safe links).
const corpus: [string, string][] = [
  ['Trucar al client\nDemanar pressupost', '<p>Trucar al client<br>\nDemanar pressupost</p>\n'],
  ['Primer paràgraf\n\nSegon', '<p>Primer paràgraf</p>\n<p>Segon</p>\n'],
  ['- un\n- dos', '<ul>\n<li>un</li>\n<li>dos</li>\n</ul>\n'],
  ['Veure https://example.com', '<p>Veure <a href="https://example.com" rel="noopener noreferrer nofollow" target="_blank">https://example.com</a></p>\n'],
  ['1. a\n2. b\n\n> cita\nlínia 2', '<ol>\n<li>a</li>\n<li>b</li>\n</ol>\n<blockquote>\n<p>cita<br>\nlínia 2</p>\n</blockquote>\n'],
  ['[l](javascript:x) mailto:a@b.c', '<p>[l](javascript:x) <a href="mailto:a@b.c" rel="noopener noreferrer nofollow" target="_blank">mailto:a@b.c</a></p>\n'],
  ['```\nnpm i\nnpm t\n```', '<pre><code>npm i\nnpm t\n</code></pre>\n'],
  ['<b>cru</b> i ![img](https://x.test/a.png)', '<p>&lt;b&gt;cru&lt;/b&gt; i !<a href="https://x.test/a.png" rel="noopener noreferrer nofollow" target="_blank">img</a></p>\n'],
]

describe('server Markdown for descriptions (block-editor OR-1)', () => {
  it('plain descriptions render exactly as in v0.11.0', () => {
    for (const [source, html] of corpus) expect(renderDescription(source, 'plain')).toBe(html)
    for (const [source, html] of corpus) expect(renderMarkdown(source)).toBe(html) // other fields keep `breaks`
  })

  it('markdown descriptions: a single newline is a space; hard breaks, tables, strikethrough and task lists render', () => {
    expect(renderDescription('una\ndues', 'markdown')).toBe('<p>una\ndues</p>\n')
    expect(renderDescription('una\\\ndues', 'markdown')).toBe('<p>una<br>\ndues</p>\n')
    expect(renderDescription('| a | b |\n|---|---|\n| 1 | 2 |', 'markdown')).toContain('<table>')
    expect(renderDescription('~~fet~~', 'markdown')).toBe('<p><s>fet</s></p>\n')
    const list = renderDescription('- [ ] pendent\n- [x] fet\n- normal', 'markdown')!
    expect(list).toContain('<li class="task-list-item"><input class="task-list-item-checkbox" type="checkbox" disabled> pendent</li>')
    expect(list).toContain('<li class="task-list-item"><input class="task-list-item-checkbox" type="checkbox" checked disabled> fet</li>')
    expect(list).toContain('<li>normal</li>')
    expect(list).toContain('<ul class="contains-task-list">')
    // Still safe: no raw HTML, no images, no javascript: links.
    expect(renderDescription('- [ ] <img src=x onerror=alert(1)> [a](javascript:alert(1))', 'markdown')).not.toMatch(/<img|href="javascript/)
    expect(renderDescription(null, 'markdown')).toBeNull()
    expect(renderDescription('', 'plain')).toBeNull()
  })

  it('tasks and projects: what is written is markdown, what was there stays plain until someone edits it', async () => {
    const admin = await makeUser('admin', 'Admin')
    const area = await createArea(admin, { name: 'Web', visibility: 'all_internal' })
    const p = await createProject(admin, { areaId: area.id, name: 'Web nova', description: 'una\ndues' })
    expect(p.descriptionFormat).toBe('markdown')
    const t = await createTask(admin, p.id, { title: 'Maqueta', description: 'Pas 1\nPas 2' })
    expect(t.descriptionFormat).toBe('markdown')
    expect((await getTask(admin, t.id)).descriptionHtml).toBe('<p>Pas 1\nPas 2</p>\n')
    expect((await getProject(admin, p.id)).descriptionHtml).toBe('<p>una\ndues</p>\n')

    // A description from before v0.12.0 (as the migration leaves it).
    await getDb().update(tasks).set({ descriptionFormat: 'plain' }).where(eq(tasks.id, t.id))
    await getDb().update(projects).set({ descriptionFormat: 'plain' }).where(eq(projects.id, p.id))
    const old = await getTask(admin, t.id)
    expect(old).toMatchObject({ descriptionFormat: 'plain', descriptionHtml: '<p>Pas 1<br>\nPas 2</p>\n' })
    expect((await getProject(admin, p.id)).descriptionHtml).toBe('<p>una<br>\ndues</p>\n')
    // Editing something else keeps it plain; writing the description makes it markdown.
    const renamed = await updateTask(admin, t.id, old.version, { title: 'Maqueta v2' })
    expect(renamed.descriptionFormat).toBe('plain')
    const edited = await updateTask(admin, t.id, renamed.version, { description: 'Pas 1\\\nPas 2' })
    expect(edited.descriptionFormat).toBe('markdown')
    expect((await getTask(admin, t.id)).descriptionHtml).toBe('<p>Pas 1<br>\nPas 2</p>\n')
    const proj = await getProject(admin, p.id)
    expect((await updateProject(admin, p.id, proj.version, { name: 'Web' })).descriptionFormat).toBe('plain')
    expect((await updateProject(admin, p.id, proj.version + 1, { description: null })).descriptionFormat).toBe('markdown')
  })

  it('text copied from a field that keeps line breaks stays plain (a quick-list note turned into a task)', async () => {
    const admin = await makeUser('admin', 'Admin')
    const area = await createArea(admin, { name: 'Web', visibility: 'all_internal' })
    const p = await createProject(admin, { areaId: area.id, name: 'Web nova' })
    const item = await createItem(admin, { title: 'Revisar', note: 'línia 1\nlínia 2' })
    const done = await convertItem(admin, item.id, { projectId: p.id, version: item.version })
    const t = await getTask(admin, done.taskId!)
    expect(t).toMatchObject({ descriptionFormat: 'plain', descriptionHtml: '<p>línia 1<br>\nlínia 2</p>\n' })
  })
})

describe('task sheet (block-editor OR-2)', () => {
  it('carries subtasks, minutes of closed sessions and the next five planned blocks; an invisible task is 404', async () => {
    const admin = await makeUser('admin', 'Admin')
    const ana = await makeUser('member', 'Ana')
    const bru = await makeUser('member', 'Bru')
    const area = await createArea(admin, { name: 'Web', visibility: 'all_internal' })
    const closed = await createArea(admin, { name: 'Direcció', visibility: 'members' })
    const p = await createProject(admin, { areaId: area.id, name: 'Web nova' })
    const t = await createTask(admin, p.id, { title: 'Maqueta', estimateMinutes: 120 })
    await createTask(admin, p.id, { title: 'Capçalera', parentId: t.id })
    await createTask(admin, p.id, { title: 'Peu', parentId: t.id, status: 'done' })
    const at = (s: string) => new Date(s)
    await createEntry(ana, { taskId: t.id, startedAt: at('2026-11-02T09:00:00Z'), endedAt: at('2026-11-02T10:30:00Z') })
    await createEntry(bru, { taskId: t.id, startedAt: at('2026-11-03T09:00:00Z'), endedAt: at('2026-11-03T09:20:30Z') })
    await startTimer(admin, t.id) // running: not counted
    for (let d = 10; d <= 16; d++) await createBlock(ana, { taskId: t.id, startsAt: at(`2026-11-${d}T08:00:00Z`), endsAt: at(`2026-11-${d}T09:00:00Z`) })
    await createBlock(bru, { taskId: t.id, startsAt: at('2026-11-09T08:00:00Z'), endsAt: at('2026-11-09T09:00:00Z') }) // ended before «now»
    const sheet = await getTask(bru, t.id, at('2026-11-09T12:00:00Z'))
    expect(sheet.subtasks.map(x => [x.title, x.status])).toEqual([['Capçalera', 'pending'], ['Peu', 'done']])
    expect(sheet.loggedMinutes).toBe(110)
    expect(sheet.overEstimate).toBe(false) // 110 of 120
    // Over the estimate by the board's rule; never without an estimate.
    const tight = await createTask(admin, p.id, { title: 'Justa', estimateMinutes: 30 })
    await createEntry(ana, { taskId: tight.id, startedAt: at('2026-11-04T09:00:00Z'), endedAt: at('2026-11-04T10:00:00Z') })
    expect(await getTask(bru, tight.id, at('2026-11-09T12:00:00Z'))).toMatchObject({ loggedMinutes: 60, overEstimate: true })
    const open = await createTask(admin, p.id, { title: 'Oberta' })
    await createEntry(ana, { taskId: open.id, startedAt: at('2026-11-05T09:00:00Z'), endedAt: at('2026-11-05T10:00:00Z') })
    expect(await getTask(bru, open.id, at('2026-11-09T12:00:00Z'))).toMatchObject({ estimateMinutes: null, loggedMinutes: 60, overEstimate: false })
    expect(sheet.upcomingBlocks.map(b => [b.userName, b.startsAt.toISOString().slice(0, 10)])).toEqual(
      [10, 11, 12, 13, 14].map(d => ['Ana', `2026-11-${d}`]))
    const hidden = await createProject(admin, { areaId: closed.id, name: 'Confidencial' })
    const secret = await createTask(admin, hidden.id, { title: 'Secret' })
    await expectFail(getTask(ana, secret.id), 404)
  })
})

describe('plain descriptions opened in the block editor (block-editor OR-3)', () => {
  it('single newlines become hard breaks, so the saved markdown renders as the plain text did', async () => {
    const { plainToMarkdown } = await import('../shared/utils/plain-markdown')
    const samples = [
      'Trucar al client\nDemanar pressupost',
      'Primer paràgraf\n\nSegon\ntercer',
      '- un\n- dos\n\nText\n- llista just després',
      '1. a\n2. b\n\n> cita\nlínia 2',
      '```\nnpm i\nnpm t\n```\ndesprés del codi\ni més',
      '# Títol\ntext sota\n---\nfinal',
      'Veure https://example.com\nmailto:a@b.c',
      '| a | b |\n|---|---|\n| 1 | 2 |',
      'ja amb salt\\\nmanual',
    ]
    for (const s of samples) expect(renderDescription(plainToMarkdown(s), 'markdown'), s).toBe(renderDescription(s, 'plain'))
    expect(plainToMarkdown('a\nb')).toBe('a\\\nb')
    expect(plainToMarkdown('```\na\nb\n```')).toBe('```\na\nb\n```')
  })
})
