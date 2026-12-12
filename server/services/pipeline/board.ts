// Light CRM board (v0.10.0, clients-pipeline 02/03): every client by stage, moving between stages, and the sales
// fields of the client record. Internal only (people and agents): a client user never reaches any of it.
import { and, asc, eq, ilike, inArray, isNull, lt, sql } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../../database'
import { clientAccounts, clientNextSteps, plannedProjects, projects, user } from '../../database/schema'
import { CLIENT_SOURCES, CLIENT_STAGES, LOST_REASONS } from '../../database/schema/work'
import { STEP_STAGES } from '../../../shared/utils/pipeline'
import { requireInternalUser, type Actor } from '../access/actor'
import { projectVisible } from '../access/scope'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { emitEvent } from '../automations/events'
import { toCsv } from '../exports'
import { insertStep, localNow, nearestSteps, type StepInput } from './next-steps'
import { openPlannedFor, sumValues } from './planned-projects'

export type Stage = typeof CLIENT_STAGES[number]
export type LostReason = typeof LOST_REASONS[number]
export type Source = typeof CLIENT_SOURCES[number]

const requireInternal = (actor: Actor) => { if (actor.role === 'client') fail(403, 'forbidden') }
const DAY = 86_400_000
/** Whole days since the client entered its stage (the card's and the record's «N dies»). */
export const daysInStage = (since: Date, now = Date.now()) => Math.max(0, Math.floor((now - since.getTime()) / DAY))

/** Open projects of a client that the actor can see (never a count that reveals private areas). */
const openProjects = (actor: Actor) => sql<number>`(select count(*)::int from ${projects} where ${projects.clientId} = ${clientAccounts.id}
  and ${projects.status} in ('draft', 'active', 'on_hold') and ${projectVisible(actor)})`

function cards(actor: Actor, f: { ownerId?: string, includeInactive?: boolean, id?: string, q?: string }) {
  return getDb().select({
    id: clientAccounts.id, name: clientAccounts.name, status: clientAccounts.status, stage: clientAccounts.stage,
    stageChangedAt: clientAccounts.stageChangedAt, lostReason: clientAccounts.lostReason,
    salesOwnerId: clientAccounts.salesOwnerId, salesOwnerName: user.name, openProjects: openProjects(actor), version: clientAccounts.version,
  }).from(clientAccounts).leftJoin(user, eq(user.id, clientAccounts.salesOwnerId))
    .where(and(
      f.includeInactive ? undefined : eq(clientAccounts.status, 'active'),
      f.ownerId ? eq(clientAccounts.salesOwnerId, f.ownerId) : undefined,
      f.id ? eq(clientAccounts.id, f.id) : undefined,
      f.q?.trim() ? ilike(clientAccounts.name, `%${f.q.trim().replace(/[\\%_]/g, m => `\\${m}`)}%`) : undefined,
    )).orderBy(asc(clientAccounts.stageChangedAt), asc(clientAccounts.name))
}

type CardRow = Awaited<ReturnType<typeof cards>>[number]

/**
 * Won offers whose project still has to be prepared (v0.37.0 `needs_preparation`), per client: the card says «Projecte
 * per preparar» (visual-redesign OR-11). Only projects the actor can see, never archived or completed ones.
 */
async function toPrepareFor(actor: Actor, clientIds: string[]) {
  if (!clientIds.length) return []
  return getDb().select({ clientId: plannedProjects.clientId, projectId: projects.id, offerName: plannedProjects.name, templateId: plannedProjects.templateId })
    .from(plannedProjects).innerJoin(projects, eq(projects.id, plannedProjects.projectId))
    .where(and(inArray(plannedProjects.clientId, clientIds), eq(plannedProjects.status, 'won'), eq(projects.needsPreparation, true),
      sql`${projects.status} not in ('archived', 'completed')`, projectVisible(actor)))
    .orderBy(asc(plannedProjects.createdAt))
}

/** Cards with their nearest next step and open planned projects; amounts only with the finance permission (05). */
async function decorate(actor: Actor, rows: CardRow[]) {
  const ids = rows.map(r => r.id)
  const [steps, planned, prepare] = await Promise.all([nearestSteps(ids), openPlannedFor(ids), toPrepareFor(actor, ids)])
  const now = Date.now()
  return rows.map((r) => {
    const mine = planned.filter(p => p.clientId === r.id)
    const ready = prepare.filter(p => p.clientId === r.id)
    return {
      ...r, daysInStage: daysInStage(r.stageChangedAt, now), nextStep: steps.get(r.id) ?? null,
      openPlanned: mine.length, ...(actor.canViewFinance ? { plannedValue: sumValues(mine) } : {}),
      toPrepare: ready.map(p => ({ projectId: p.projectId, offerName: p.offerName })), _planned: mine, _templates: [...mine.map(p => p.templateId), ...ready.map(p => p.templateId)],
    }
  })
}
const strip = <T extends { _planned: unknown, _templates: unknown }>({ _planned, _templates, ...card }: T) => card

/** A next step is expected in these stages (04): not on hold (it shows the date to resume), not lost. */
export const NEEDS_STEP: Stage[] = [...STEP_STAGES]
export type Attention = 'overdue' | 'no_step'
export interface BoardFilter { ownerId?: string, includeInactive?: boolean, templateId?: string, q?: string, attention?: Attention }

/**
 * The kanban: the six stages in order, each with its clients (oldest in the stage first), its open offers (idea + sent)
 * and, with the finance permission, their value. `counts` (visual-redesign OR-11) follow the search, the owner and the
 * service, never the attention filter itself: clients whose nearest step is overdue, clients in a stage that expects a
 * step without one, and every open overdue step of the team (the «Propers passos» tab).
 */
export async function getBoard(actor: Actor, f: BoardFilter = {}) {
  requireInternal(actor)
  let all = await decorate(actor, await cards(actor, f))
  // v0.37.0: only clients with an open offer of this service (or a won one whose project is still to prepare).
  if (f.templateId) all = all.filter(c => c._templates.includes(f.templateId!))
  const overdue = (c: typeof all[number]) => c.nextStep?.state === 'overdue'
  const noStep = (c: typeof all[number]) => !c.nextStep && NEEDS_STEP.includes(c.stage as Stage)
  const { date: today } = await localNow()
  const [late] = await getDb().select({ n: sql<number>`count(*)::int` }).from(clientNextSteps).where(and(eq(clientNextSteps.status, 'open'), lt(clientNextSteps.dueDate, today)))
  const counts = { overdue: all.filter(overdue).length, withoutStep: all.filter(noStep).length, overdueSteps: late?.n ?? 0 }
  if (f.attention) all = all.filter(f.attention === 'overdue' ? overdue : noStep)
  return {
    stages: CLIENT_STAGES.map((stage) => {
      const clients = all.filter(r => r.stage === stage)
      const offers = clients.flatMap(c => c._planned)
      return { stage, count: clients.length, clients: clients.map(strip), openOffers: offers.length, ...(actor.canViewFinance ? { value: sumValues(offers) } : {}) }
    }),
    counts,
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
    // `since`: when the stage it leaves began, so «Desfés» (feed.ts) gives it back its own date.
    await audit(tx, actor, 'client.stage', 'client', id, { from: c.stage, to: input.stage, ...(input.stage !== c.stage ? { since: c.stageChangedAt.toISOString() } : {}), ...(input.stage === 'lost' ? { reason: input.lostReason, withNote: !!input.lostNote?.trim() } : {}) })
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
