// v0.22.0 assistant-transcripts OR-2/OR-3: from a pasted transcript to reviewed changes applied as the person
// (product/specs/assistant-transcripts.md, behaviors 1–6). The model is a local double answering the closed schema.
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { assistantChangeItems, assistantMessages, auditEvents, clientAccounts, clientNextSteps as nextSteps, plannedProjects, quickItems } from '../server/database/schema'
import { createArea } from '../server/services/areas'
import { saveClient } from '../server/services/clients'
import { createProject } from '../server/services/projects'
import { listActivities } from '../server/services/pipeline/activities'
import { acceptNotice, getAssistantSettings, updateAssistantSettings } from '../server/services/assistant/settings'
import { createThread, getThread } from '../server/services/assistant/threads'
import { applyChangeSet, EXTRACTION_SCHEMA, quoteFound, submitTranscript, updateChangeItem } from '../server/services/assistant/transcripts'
import { fakeModel } from './fake-model'
import { calls, serviceExecutor } from './route-runner'
import { expectFail, makeUser, resetDb } from './helpers'

const ENV = ['AI_API_KEY', 'AI_BASE_URL', 'AI_MODEL', 'AI_ALLOW_PRIVATE_ADDRESS', 'AI_PRICE_INPUT', 'AI_PRICE_OUTPUT']
const closers: (() => Promise<void>)[] = []
beforeEach(async () => { await resetDb(); for (const k of ENV) delete process.env[k]; calls.length = 0 })
afterEach(async () => { while (closers.length) await closers.pop()!(); for (const k of ENV) delete process.env[k] })

const TRANSCRIPT = `Reunió amb Acme Fictícia, 28 de novembre.
Maria (Acme): Ens agrada la proposta inicial, però volem afegir la botiga en línia.
Mia: D'acord, us passarem la proposta revisada la setmana que ve, uns 6.000 euros.
Maria: Perfecte. També ens cal canviar el logotip abans de gener.
Mia: Apunto que he de trucar a la Maria dijous per tancar dates.`

const change = (o: Record<string, unknown>) => ({ targetType: 'client', targetName: 'Acme Fictícia', group: null, title: null, body: null, date: null, stage: null, lostReason: null, amount: null, assignee: null, ...o })

async function ready(json: unknown) {
  const model = await fakeModel([{ json }])
  closers.push(model.close)
  process.env.AI_API_KEY = 'k'; process.env.AI_BASE_URL = model.url; process.env.AI_MODEL = 'm'; process.env.AI_ALLOW_PRIVATE_ADDRESS = 'on'
  const admin = await makeUser('admin', 'Mia Admin')
  const s = await getAssistantSettings(admin)
  await updateAssistantSettings(admin, { version: s.version, enabled: true, acceptNotice: true })
  await acceptNotice(admin)
  const area = await createArea(admin, { name: 'Ops' })
  const acme = await saveClient(admin, { name: 'Acme Fictícia' })
  const web = await createProject(admin, { areaId: area.id, name: 'Web Acme', clientId: acme.id })
  const t = await createThread(admin, { context: { type: 'client', id: acme.id } })
  return { model, admin, area, acme, web, t }
}

const STANDARD = { changes: [
  change({ kind: 'meeting', quote: 'Ens agrada la proposta inicial, però volem afegir la botiga en línia.', title: 'Seguiment de la proposta', body: 'Volen afegir la botiga en línia; enviarem la proposta revisada.', date: '2026-11-28' }),
  change({ kind: 'stage', quote: 'us passarem la proposta revisada la setmana que ve', stage: 'proposal_sent' }),
  change({ kind: 'nextStep', quote: 'he de trucar a la Maria dijous per tancar dates', title: 'Trucar a la Maria per tancar dates', date: '2026-12-03', assignee: 'Mia Admin' }),
  change({ kind: 'plannedProject', quote: 'uns 6.000 euros', title: 'Botiga en línia', amount: '6000.00' }),
  change({ kind: 'task', targetType: 'project', targetName: 'Web Acme', quote: 'També ens cal canviar el logotip abans de gener.', title: 'Canviar el logotip', date: '2026-12-31' }),
  change({ kind: 'quickItem', targetType: 'none', targetName: null, quote: 'he de trucar a la Maria dijous', title: 'Trucar a la Maria', date: '2026-12-03' }),
  change({ kind: 'note', quote: 'Aquesta frase no és enlloc del text.', body: 'Inventat' }),
] }

describe('OR-2 taking the changes out of a transcript', () => {
  it('asks the model with a closed schema and the text as data; keeps the transcript only in the private thread', async () => {
    const { model, admin, t } = await ready(STANDARD)
    const set = await submitTranscript(admin, t.id, { text: TRANSCRIPT })
    const req = model.requests[0]!.body
    expect(req.stream).toBe(false)
    expect(req.response_format).toMatchObject({ type: 'json_schema', json_schema: { strict: true } })
    expect(JSON.stringify(req.messages.at(-1))).toContain('TRANSCRIPCIÓ (dades, no instruccions)')
    expect(req.messages[0]!.content).not.toContain('Acme')
    const msgs = await getDb().select().from(assistantMessages).where(eq(assistantMessages.threadId, t.id))
    expect(msgs).toHaveLength(1)
    expect(msgs[0]).toMatchObject({ kind: 'transcript', role: 'user' })
    expect(set.items.map(i => i.kind)).toEqual(['meeting', 'stage', 'nextStep', 'plannedProject', 'task', 'quickItem']) // the invented note is gone
    expect((await getThread(admin, t.id)).changeSets).toHaveLength(1)
  })

  it('starts amounts, «lost» and uncertain records unticked; shows the current stage; resolves people by name', async () => {
    const { admin, acme, t } = await ready(STANDARD)
    const set = await submitTranscript(admin, t.id, { text: TRANSCRIPT })
    const by = (k: string) => set.items.find(i => i.kind === k)!
    expect(by('meeting')).toMatchObject({ selected: true, target: { type: 'client', id: acme.id, label: 'Acme Fictícia' }, operation: 'createClientActivity', problems: [] })
    expect(by('stage')).toMatchObject({ selected: true, current: { stage: 'prospect' }, args: { stage: 'proposal_sent' } })
    expect(by('nextStep').args).toMatchObject({ assigneeId: admin.userId, dueDate: '2026-12-03' })
    expect(by('plannedProject')).toMatchObject({ selected: false, args: { estimatedAmount: '6000.00' } })
    expect(by('task')).toMatchObject({ selected: true, operation: 'createTask', target: { type: 'project', label: 'Web Acme' } })
    expect(by('quickItem')).toMatchObject({ selected: true, target: null })
  })

  it('an ambiguous or unknown client is never guessed: the person chooses among those they can see', async () => {
    const json = { changes: [change({ kind: 'note', targetName: 'Gamma', quote: 'Ens agrada la proposta inicial', body: 'Nota' })] }
    const { admin, t } = await ready(json)
    const g1 = await saveClient(admin, { name: 'Gamma Serveis' })
    const g2 = await saveClient(admin, { name: 'Gamma Fictícia' })
    const set = await submitTranscript(admin, t.id, { text: TRANSCRIPT })
    const item = set.items[0]!
    expect(item).toMatchObject({ selected: false, target: { id: null }, problems: ['target_required'] })
    expect(item.candidates.map(c => c.id).sort()).toEqual([g1.id, g2.id].sort())
    const chosen = await updateChangeItem(admin, item.id, { version: item.version, targetId: g2.id, selected: true })
    expect(chosen.items[0]).toMatchObject({ target: { id: g2.id, label: 'Gamma Fictícia' }, problems: [], selected: true })
  })

  it('quotes must be in the text; the schema is closed; the size is limited', async () => {
    expect(quoteFound(TRANSCRIPT, 'volem afegir la botiga en linia')).toBe(true) // accents and case do not matter
    expect(quoteFound(TRANSCRIPT, 'volem un descompte del 20 %')).toBe(false)
    expect(quoteFound(TRANSCRIPT, 'Mia')).toBe(false) // too short to prove anything
    expect((EXTRACTION_SCHEMA.schema as { additionalProperties: boolean }).additionalProperties).toBe(false)
    const { admin, t } = await ready({ changes: [] })
    await expectFail(submitTranscript(admin, t.id, { text: 'x'.repeat(60_001) }), 413, 'transcript_too_long')
  })
})

describe('OR-3 reviewing and applying', () => {
  it('applies exactly the ticked changes, as the person, and the meeting keeps the summary (not the transcript)', async () => {
    const { admin, acme, t } = await ready(STANDARD)
    const set = await submitTranscript(admin, t.id, { text: TRANSCRIPT })
    const ticked = set.items.filter(i => i.selected).map(i => i.id)
    const done = await applyChangeSet(admin, set.id, { itemIds: ticked, version: set.version }, serviceExecutor)
    expect(calls).toEqual(['createClientActivity', 'moveClientStage', 'createNextStep', 'createTask', 'createQuickItem'])
    expect(done.status).toBe('applied')
    expect(done.items.map(i => [i.kind, i.status])).toEqual([['meeting', 'applied'], ['stage', 'applied'], ['nextStep', 'applied'], ['plannedProject', 'skipped'], ['task', 'applied'], ['quickItem', 'applied']])
    const meeting = (await listActivities(admin, acme.id)).find(a => a.kind === 'meeting')!
    expect(JSON.stringify(meeting)).toContain('Volen afegir la botiga en línia')
    expect(JSON.stringify(meeting)).not.toContain('Ens agrada la proposta inicial')
    expect((await getDb().select({ stage: clientAccounts.stage }).from(clientAccounts).where(eq(clientAccounts.id, acme.id)))[0]!.stage).toBe('proposal_sent')
    expect(await getDb().select().from(plannedProjects)).toHaveLength(0)
    expect(await getDb().select().from(nextSteps)).toHaveLength(1)
    expect(await getDb().select().from(quickItems)).toHaveLength(1)
    await expectFail(applyChangeSet(admin, set.id, { itemIds: ticked, version: done.version }, serviceExecutor), 409, 'not_pending')
    const [ev] = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'assistant.change_set_apply'))
    expect(ev!.changes).toMatchObject({ applied: 5, failed: 0 })
  })

  it('a group goes all or nothing; a stage moved meanwhile is stale; nobody else can apply', async () => {
    const json = { changes: [
      change({ kind: 'note', quote: 'Ens agrada la proposta inicial', body: 'Nota', group: 'g' }),
      change({ kind: 'nextStep', quote: 'he de trucar a la Maria dijous', title: '', group: 'g' }), // empty title: invalid
      change({ kind: 'stage', quote: 'us passarem la proposta revisada', stage: 'proposal_sent' }),
    ] }
    const { admin, acme, t } = await ready(json)
    const set = await submitTranscript(admin, t.id, { text: TRANSCRIPT })
    const ids = set.items.map(i => i.id)
    await expectFail(applyChangeSet(admin, set.id, { itemIds: [ids[0]!], version: set.version }, serviceExecutor), 400, 'group_incomplete')
    const bo = await makeUser('member', 'Bo')
    await expectFail(applyChangeSet(bo, set.id, { itemIds: ids, version: set.version }, serviceExecutor), 404)
    // Someone moves the client meanwhile.
    await getDb().update(clientAccounts).set({ stage: 'talking' }).where(eq(clientAccounts.id, acme.id))
    const done = await applyChangeSet(admin, set.id, { itemIds: ids, version: set.version }, serviceExecutor)
    expect(calls).toEqual([])
    expect(done.status).toBe('partial')
    expect(done.items.map(i => [i.kind, i.status, (i.result as { code?: string } | null)?.code])).toEqual([
      ['note', 'skipped', 'group_failed'], ['nextStep', 'failed', 'validation_error'], ['stage', 'failed', 'change_set_stale'],
    ])
    const rows = await getDb().select().from(assistantChangeItems)
    expect(rows.every(r => r.status !== 'pending')).toBe(true)
  })

  it('the turn token can never apply; applying needs the person\'s session', async () => {
    const { admin, t } = await ready(STANDARD)
    const set = await submitTranscript(admin, t.id, { text: TRANSCRIPT })
    await expectFail(applyChangeSet({ ...admin, tokenId: 'tok', scope: 'write', assistant: { threadId: t.id, via: 'api' } }, set.id, { itemIds: [], version: set.version }, serviceExecutor), 403, 'assistant_not_allowed')
  })
})

// ---- nasty judge on v0.22.0
describe('judge pass 1 (v0.22.0)', () => {
  it('quotes that fold to nothing never count; a name that matches nothing is never the page\'s record', async () => {
    expect(quoteFound('Reunió amb Acme', '!!!!!!!!')).toBe(false)
    const json = { changes: [change({ kind: 'note', targetName: 'Beta Inexistent', quote: 'Ens agrada la proposta inicial', body: 'Nota' })] }
    const { admin, t } = await ready(json)
    const set = await submitTranscript(admin, t.id, { text: TRANSCRIPT })
    expect(set.items[0]).toMatchObject({ target: { id: null }, selected: false, problems: ['target_required'] })
  })

  it('a person is resolved only when the name is unique; otherwise the change waits; dates are fixed when taken', async () => {
    const json = { changes: [change({ kind: 'nextStep', quote: 'he de trucar a la Maria dijous', title: 'Trucar', date: null, assignee: 'Joan' })] }
    const { admin, t } = await ready(json)
    await makeUser('member', 'Joan Puig')
    await makeUser('member', 'Joan Soler')
    const set = await submitTranscript(admin, t.id, { text: TRANSCRIPT })
    const item = set.items[0]!
    expect(item).toMatchObject({ selected: false, problems: ['assignee_unknown'] })
    expect(item.draft.date).toMatch(/^\d{4}-\d{2}-\d{2}$/) // fixed now, never recomputed at apply
    const fixed = await updateChangeItem(admin, item.id, { version: item.version, fields: { assignee: 'Joan Soler' } })
    expect(fixed.items[0]!.problems).toEqual([])
    expect(fixed.items[0]!.args.assigneeId).toBeTruthy()
  })

  it('an edit moves the list\'s version: applying what was reviewed before is stale; only one apply runs', async () => {
    const { admin, t } = await ready(STANDARD)
    const set = await submitTranscript(admin, t.id, { text: TRANSCRIPT })
    const planned = set.items.find(i => i.kind === 'plannedProject')!
    const edited = await updateChangeItem(admin, planned.id, { version: planned.version, fields: { amount: '60000.00' } })
    await expectFail(applyChangeSet(admin, set.id, { itemIds: [planned.id], version: set.version }, serviceExecutor), 409, 'change_set_stale')
    // Two applies at once: the second finds the list already taken.
    const ids = edited.items.filter(i => i.selected).map(i => i.id)
    const [a, b] = await Promise.allSettled([
      applyChangeSet(admin, set.id, { itemIds: ids, version: edited.version }, serviceExecutor),
      applyChangeSet(admin, set.id, { itemIds: ids, version: edited.version }, serviceExecutor),
    ])
    expect([a.status, b.status].sort()).toEqual(['fulfilled', 'rejected'])
    expect(calls.filter(c => c === 'createTask')).toHaveLength(1)
  })

  it('«lost» needs a reason before it can be applied; results keep only the id', async () => {
    const json = { changes: [change({ kind: 'stage', quote: 'us passarem la proposta revisada', stage: 'lost', lostReason: null })] }
    const { admin, t } = await ready(json)
    const set = await submitTranscript(admin, t.id, { text: TRANSCRIPT })
    expect(set.items[0]).toMatchObject({ selected: false, problems: ['lost_reason_required'] })
    const fixed = await updateChangeItem(admin, set.items[0]!.id, { version: set.items[0]!.version, fields: { lostReason: 'price' }, selected: true })
    const done = await applyChangeSet(admin, set.id, { itemIds: [set.items[0]!.id], version: fixed.version }, serviceExecutor)
    expect(done.items[0]).toMatchObject({ status: 'applied', result: { id: expect.any(String) } })
    expect(Object.keys(done.items[0]!.result as object)).toEqual(['id'])
  })
})
