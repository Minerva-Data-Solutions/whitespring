// Light CRM board (v0.10.0, clients-pipeline 02/03): every client by stage, moving between stages, and the sales
// fields of the client record. Internal only (people and agents): a client user never reaches any of it.
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../../database'
import { clientAccounts, plannedProjects, projects, user } from '../../database/schema'
import { CLIENT_SOURCES, CLIENT_STAGES, LOST_REASONS } from '../../database/schema/work'
import { requireInternalUser, type Actor } from '../access/actor'
import { projectVisible } from '../access/scope'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { emitEvent } from '../automations/events'
import { toCsv } from '../exports'
import { insertStep, nearestSteps, type StepInput } from './next-steps'
import { openPlannedFor, sumValues } from './planned-projects'

export type Stage = typeof CLIENT_STAGES[number]
export type LostReason = typeof LOST_REASONS[number]
export type Source = typeof CLIENT_SOURCES[number]

const requireInternal = (actor: Actor) => { if (actor.role === 'client') fail(403, 'forbidden') }
const DAY = 86_400_000

/** Open projects of a client that the actor can see (never a count that reveals private areas). */
const openProjects = (actor: Actor) => sql<number>`(select count(*)::int from ${projects} where ${projects.clientId} = ${clientAccounts.id}
  and ${projects.status} in ('draft', 'active', 'on_hold') and ${projectVisible(actor)})`

function cards(actor: Actor, f: { ownerId?: string, includeInactive?: boolean, id?: string }) {
  return getDb().select({
    id: clientAccounts.id, name: clientAccounts.name, status: clientAccounts.status, stage: clientAccounts.stage,
    stageChangedAt: clientAccounts.stageChangedAt, lostReason: clientAccounts.lostReason,
    salesOwnerId: clientAccounts.salesOwnerId, salesOwnerName: user.name, openProjects: openProjects(actor), version: clientAccounts.version,
  }).from(clientAccounts).leftJoin(user, eq(user.id, clientAccounts.salesOwnerId))
    .where(and(
      f.includeInactive ? undefined : eq(clientAccounts.status, 'active'),
      f.ownerId ? eq(clientAccounts.salesOwnerId, f.ownerId) : undefined,
      f.id ? eq(clientAccounts.id, f.id) : undefined,
    )).orderBy(asc(clientAccounts.stageChangedAt), asc(clientAccounts.name))
}

type CardRow = Awaited<ReturnType<typeof cards>>[number]

/** Cards with their nearest next step and open planned projects; amounts only with the finance permission (05). */
async function decorate(actor: Actor, rows: CardRow[]) {
  const ids = rows.map(r => r.id)
  const [steps, planned] = await Promise.all([nearestSteps(ids), openPlannedFor(ids)])
  const now = Date.now()
  return rows.map((r) => {
    const mine = planned.filter(p => p.clientId === r.id)
    return {
      ...r, daysInStage: Math.max(0, Math.floor((now - r.stageChangedAt.getTime()) / DAY)), nextStep: steps.get(r.id) ?? null,
      openPlanned: mine.length, ...(actor.canViewFinance ? { plannedValue: sumValues(mine) } : {}), _planned: mine,
    }
  })
}
const strip = <T extends { _planned: unknown }>({ _planned, ...card }: T) => card

/** The kanban: the six stages in order, each with its clients (oldest in the stage first) and, with the finance permission, its value. */
export async function getBoard(actor: Actor, f: { ownerId?: string, includeInactive?: boolean, templateId?: string } = {}) {
  requireInternal(actor)
  let all = await decorate(actor, await cards(actor, f))
  // v0.37.0: only clients with an open offer of this service.
  if (f.templateId) {
    const ids = new Set((await getDb().select({ c: plannedProjects.clientId }).from(plannedProjects)
      .where(and(eq(plannedProjects.templateId, f.templateId), inArray(plannedProjects.status, ['idea', 'sent']), isNull(plannedProjects.archivedAt)))).map(r => r.c))
    all = all.filter(c => ids.has(c.id))
  }
  return {
    stages: CLIENT_STAGES.map((stage) => {
      const clients = all.filter(r => r.stage === stage)
      return { stage, count: clients.length, clients: clients.map(strip), ...(actor.canViewFinance ? { value: sumValues(clients.flatMap(c => c._planned)) } : {}) }
    }),
  }
}

async function requireClient(id: string) {
  const [c] = await getDb().select().from(clientAccounts).where(eq(clientAccounts.id, id))
  return c ?? notFound()
}

export interface StageMove { stage: Stage, lostReason?: LostReason | null, lostNote?: string | null, version: number, nextStep?: StepInput | null }

/**
 * Move a client (02): by hand, from the board, the record or the list. Lost needs a reason from the short list; the
 * reason is cleared when the client leaves Lost (it stays in the audit trail). Optimistic `version`. A next step can
 * come with the move (e.g. On hold with the date to resume, 04), in the same transaction.
 */
export async function moveStage(actor: Actor, id: string, input: StageMove) {
  requireInternal(actor)
  const c = await requireClient(id)
  if (input.stage === 'lost' && !input.lostReason) fail(400, 'lost_reason_required')
  const db = getDb()
  if (input.stage === c.stage && input.stage !== 'lost') {
    if (input.nextStep) await db.transaction(tx => insertStep(tx, actor, id, input.nextStep!))
    return getCard(actor, id)
  }
  await db.transaction(async (tx) => {
    const [u] = await tx.update(clientAccounts).set({
      stage: input.stage, stageChangedAt: input.stage === c.stage ? c.stageChangedAt : new Date(),
      lostReason: input.stage === 'lost' ? input.lostReason! : null, lostNote: input.stage === 'lost' ? input.lostNote?.trim() || null : null,
      version: sql`${clientAccounts.version} + 1`, updatedAt: new Date(),
    }).where(and(eq(clientAccounts.id, id), eq(clientAccounts.version, input.version))).returning({ id: clientAccounts.id })
    if (!u) fail(409, 'stale')
    await audit(tx, actor, 'client.stage', 'client', id, { from: c.stage, to: input.stage, ...(input.stage === 'lost' ? { reason: input.lostReason, withNote: !!input.lostNote?.trim() } : {}) })
    if (input.stage !== c.stage) await emitStageChanged(tx, actor, c, input.stage, input.stage === 'lost' ? input.lostReason! : null)
    if (input.nextStep) await insertStep(tx, actor, id, input.nextStep)
  })
  return getCard(actor, id)
}

/** `client.stage_changed` for the automations (06): ids, names and stages; never amounts. */
export async function emitStageChanged(tx: DbOrTx, actor: Actor, c: { id: string, name: string, stage: string }, to: string, lostReason: string | null) {
  await emitEvent(tx, actor, 'client.stage_changed', null, { clientId: c.id, clientName: c.name, from: c.stage, to, lostReason }, c.id)
}

export async function getCard(actor: Actor, id: string) {
  requireInternal(actor)
  const [r] = await cards(actor, { includeInactive: true, id })
  if (!r) notFound()
  return strip((await decorate(actor, [r!]))[0]!)
}

export interface SalesInput { salesOwnerId?: string | null, source?: Source | null, website?: string | null, version: number }

/** The sales fields of the record (03): owner (a person of the team, never an agent), source and website. */
export async function updateSales(actor: Actor, id: string, input: SalesInput) {
  requireInternal(actor)
  await requireClient(id)
  const db = getDb()
  if (input.salesOwnerId) await requireInternalUser(db, input.salesOwnerId, { personOnly: true }).catch(() => fail(400, 'sales_owner_invalid'))
  if (input.website && !/^https?:\/\/[^\s]+$/i.test(input.website)) fail(400, 'validation_error', { issues: [{ path: 'website', code: 'invalid_url' }] })
  await db.transaction(async (tx) => {
    const [u] = await tx.update(clientAccounts).set({
      ...(input.salesOwnerId !== undefined ? { salesOwnerId: input.salesOwnerId } : {}),
      ...(input.source !== undefined ? { source: input.source } : {}),
      ...(input.website !== undefined ? { website: input.website?.trim() || null } : {}),
      version: sql`${clientAccounts.version} + 1`, updatedAt: new Date(),
    }).where(and(eq(clientAccounts.id, id), eq(clientAccounts.version, input.version))).returning({ id: clientAccounts.id })
    if (!u) fail(409, 'stale')
    await audit(tx, actor, 'client.sales', 'client', id, { fields: Object.keys(input).filter(k => k !== 'version') })
  })
  return getCard(actor, id)
}

/** CSV of the board; the open planned value per currency only with the finance permission (05). */
export async function pipelineCsv(actor: Actor) {
  requireInternal(actor)
  const rows = await getDb().select({
    id: clientAccounts.id, name: clientAccounts.name, status: clientAccounts.status, stage: clientAccounts.stage,
    stageChangedAt: clientAccounts.stageChangedAt, lostReason: clientAccounts.lostReason, owner: user.name,
    source: clientAccounts.source, website: clientAccounts.website,
  }).from(clientAccounts).leftJoin(user, eq(user.id, clientAccounts.salesOwnerId)).orderBy(asc(clientAccounts.name))
  const planned = await openPlannedFor(rows.map(r => r.id))
  const value = (id: string) => {
    const v = sumValues(planned.filter(p => p.clientId === id))
    return [v.totals.map(t => `${t.amount} ${t.currency}`).join('; '), v.withoutAmount]
  }
  const finance = actor.canViewFinance
  return toCsv(['id', 'name', 'status', 'stage', 'stage_since', 'lost_reason', 'sales_owner', 'source', 'website', 'open_planned', ...(finance ? ['planned_value', 'planned_without_amount'] : [])],
    rows.map(r => [r.id, r.name, r.status, r.stage, r.stageChangedAt.toISOString(), r.lostReason, r.owner, r.source, r.website, planned.filter(p => p.clientId === r.id).length, ...(finance ? value(r.id) : [])]))
}
