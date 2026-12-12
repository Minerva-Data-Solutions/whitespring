// Planned projects (v0.10.0, clients-pipeline 05): what is put to a client before it is a project. Idea → Sent → Won or
// Lost. The whole internal team writes them; the estimated amount only with the finance permission (without it, it is
// neither returned nor accepted). Winning one creates the real project (draft, initial budget) and makes the client an
// active client, in one audited transaction; repeating it never duplicates.
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, type DbOrTx } from '../../database'
import { clientAccounts, plannedProjects, projects, projectTemplates } from '../../database/schema'
import type { Actor } from '../access/actor'
import { projectVisible } from '../access/scope'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { onceByKey } from '../idempotency'
import { renderMarkdown } from '../markdown'
import { emitEvent } from '../automations/events'
import { insertProject } from '../projects'
import { buildFromTemplate, InstantiateBody, plan } from '../templates/instantiate'
import { WinTemplate } from '../templates/win-template'
import { canSeeTemplate, visibleTemplate } from '../templates/templates'
import { getSettings } from '../settings'
import { emitStageChanged, type LostReason } from './board'
import { localNow } from './next-steps'

const requireInternal = (actor: Actor) => { if (actor.role === 'client') fail(403, 'forbidden') }
type Row = typeof plannedProjects.$inferSelect

/** `planned_project.status_changed` (06): names and states, never the amount. */
async function emitStatus(tx: DbOrTx, actor: Actor, r: Row, to: string, lostReason: string | null = null) {
  const [c] = await tx.select({ name: clientAccounts.name }).from(clientAccounts).where(eq(clientAccounts.id, r.clientId))
  await emitEvent(tx, actor, 'planned_project.status_changed', null, { plannedProjectId: r.id, name: r.name, clientId: r.clientId, clientName: c?.name ?? null, from: r.status, to, lostReason }, r.clientId)
}

export interface PlannedInput {
  name: string
  description?: string | null
  estimatedAmount?: string | null
  currency?: string | null
  estimatedMinutes?: number | null
  expectedOn?: string | null
  /** The service (v0.37.0): a template the actor can see; null = none. */
  templateId?: string | null
}

/** The amount travels only to people (and agents) with the finance permission; the key is absent otherwise. */
export function plannedView(actor: Actor, r: Row, ctx: ViewContext) {
  return {
    id: r.id, clientId: r.clientId, name: r.name, description: r.description, descriptionHtml: r.description ? renderMarkdown(r.description) : null,
    status: r.status, currency: r.currency, estimatedMinutes: r.estimatedMinutes, expectedOn: r.expectedOn, sentOn: r.sentOn,
    lostReason: r.lostReason, lostNote: r.lostNote,
    // The won project's id only to someone who sees it: a project in an area they are not in stays out of sight.
    projectId: r.projectId && ctx.projects.has(r.projectId) ? r.projectId : null, archivedAt: r.archivedAt, version: r.version, createdAt: r.createdAt, updatedAt: r.updatedAt,
    // The service: its name only for someone who can see the template (a private one of someone else stays nameless).
    templateId: r.templateId, templateName: r.templateId ? ctx.names.get(r.templateId) ?? null : null,
    ...(actor.canViewFinance ? { estimatedAmount: r.estimatedAmount } : {}),
  }
}

/** What `actor` can see of these offers' links: the names of their templates and which won projects are visible. */
export interface ViewContext { names: Map<string, string>, projects: Set<string> }

export async function viewContextFor(db: DbOrTx, actor: Actor, rows: Pick<Row, 'templateId' | 'projectId'>[]): Promise<ViewContext> {
  const tplIds = [...new Set(rows.map(r => r.templateId).filter((x): x is string => !!x))]
  const projectIds = [...new Set(rows.map(r => r.projectId).filter((x): x is string => !!x))]
  const [ts, ps] = await Promise.all([
    tplIds.length ? db.select({ id: projectTemplates.id, name: projectTemplates.name }).from(projectTemplates).where(and(inArray(projectTemplates.id, tplIds), canSeeTemplate(actor))) : [],
    projectIds.length ? db.select({ id: projects.id }).from(projects).where(and(inArray(projects.id, projectIds), projectVisible(actor))) : [],
  ])
  return { names: new Map(ts.map(t => [t.id, t.name])), projects: new Set(ps.map(p => p.id)) }
}

/** A service an offer can take: a template the actor sees, not archived (404 / 409 template_archived otherwise). */
async function requireService(db: DbOrTx, actor: Actor, templateId: string | null | undefined) {
  if (!templateId) return
  const t = await visibleTemplate(actor, templateId, db)
  if (t.archivedAt) fail(409, 'template_archived')
}

function guardAmount(actor: Actor, input: { estimatedAmount?: string | null }) {
  if (input.estimatedAmount != null && !actor.canViewFinance) fail(403, 'finance_forbidden')
}

async function requireClient(db: DbOrTx, id: string) {
  const [c] = await db.select().from(clientAccounts).where(eq(clientAccounts.id, id))
  return c ?? notFound()
}

async function getRow(db: DbOrTx, id: string) {
  const [r] = await db.select().from(plannedProjects).where(eq(plannedProjects.id, id))
  return r ?? notFound()
}

async function getOne(actor: Actor, id: string) {
  const db = getDb()
  const r = await getRow(db, id)
  return plannedView(actor, r, await viewContextFor(db, actor, [r]))
}

/** A client's planned projects: open first, then won and lost; archived only when asked. */
export async function listPlanned(actor: Actor, clientId: string, f: { includeArchived?: boolean } = {}) {
  requireInternal(actor)
  const db = getDb()
  await requireClient(db, clientId)
  const rows = await db.select().from(plannedProjects).where(and(eq(plannedProjects.clientId, clientId), f.includeArchived ? undefined : isNull(plannedProjects.archivedAt)))
    .orderBy(sql`case ${plannedProjects.status} when 'sent' then 0 when 'idea' then 1 when 'won' then 2 else 3 end`, asc(plannedProjects.createdAt))
  const ctx = await viewContextFor(db, actor, rows)
  return rows.map(r => plannedView(actor, r, ctx))
}

export async function createPlanned(actor: Actor, clientId: string, input: PlannedInput, key?: string) {
  requireInternal(actor)
  guardAmount(actor, input)
  const db = getDb()
  await requireClient(db, clientId)
  await requireService(db, actor, input.templateId)
  const currency = input.currency ?? (await getSettings()).currency
  const id = await onceByKey(actor.userId, key, `planned.create:${clientId}`, async (tx) => {
    const [row] = await tx.insert(plannedProjects).values({
      clientId, name: input.name.trim(), description: input.description?.trim() || null, currency,
      estimatedAmount: input.estimatedAmount ?? null, estimatedMinutes: input.estimatedMinutes ?? null, expectedOn: input.expectedOn ?? null, templateId: input.templateId ?? null, createdBy: actor.userId,
    }).returning({ id: plannedProjects.id })
    await audit(tx, actor, 'planned_project.create', 'planned_project', row!.id, { clientId, withAmount: input.estimatedAmount != null, ...(input.templateId ? { templateId: input.templateId } : {}) })
    return row!.id
  })
  return getOne(actor, id)
}

/** Open ones (idea, sent) only; a won or lost one is history. */
async function requireOpen(db: DbOrTx, id: string) {
  const r = await getRow(db, id)
  if (r.archivedAt || r.status === 'won' || r.status === 'lost') fail(409, 'planned_project_closed')
  return r
}

async function update(tx: DbOrTx, id: string, version: number, set: Partial<typeof plannedProjects.$inferInsert>) {
  const [u] = await tx.update(plannedProjects).set({ ...set, version: sql`${plannedProjects.version} + 1`, updatedAt: new Date() })
    .where(and(eq(plannedProjects.id, id), eq(plannedProjects.version, version))).returning({ id: plannedProjects.id })
  if (!u) fail(409, 'stale')
}

/** Text, hours, dates; the amount (and its currency) only with the finance permission. Audited (an amount change too). */
export async function updatePlanned(actor: Actor, id: string, input: Partial<PlannedInput> & { version: number }) {
  requireInternal(actor)
  // Clearing the amount is changing it too.
  if ((input.estimatedAmount !== undefined || input.currency !== undefined) && !actor.canViewFinance) fail(403, 'finance_forbidden')
  const db = getDb()
  const r = await requireOpen(db, id)
  if (input.templateId !== undefined && input.templateId !== r.templateId) await requireService(db, actor, input.templateId)
  await db.transaction(async (tx) => {
    await update(tx, id, input.version, {
      ...(input.templateId !== undefined ? { templateId: input.templateId } : {}),
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.description !== undefined ? { description: input.description?.trim() || null } : {}),
      ...(input.estimatedAmount !== undefined ? { estimatedAmount: input.estimatedAmount } : {}),
      ...(input.currency ? { currency: input.currency } : {}),
      ...(input.estimatedMinutes !== undefined ? { estimatedMinutes: input.estimatedMinutes } : {}),
      ...(input.expectedOn !== undefined ? { expectedOn: input.expectedOn } : {}),
    })
    const amountChanged = input.estimatedAmount !== undefined && input.estimatedAmount !== r.estimatedAmount
    await audit(tx, actor, 'planned_project.update', 'planned_project', id, {
      fields: Object.keys(input).filter(k => k !== 'version'),
      ...(amountChanged ? { estimatedAmount: { from: r.estimatedAmount, to: input.estimatedAmount } } : {}),
    })
  })
  return getOne(actor, id)
}

/** Sent today (local date). It never moves the client: the UI only offers it (05). */
export async function sendPlanned(actor: Actor, id: string, input: { version: number }) {
  requireInternal(actor)
  const db = getDb()
  const r = await requireOpen(db, id)
  const { date } = await localNow()
  await db.transaction(async (tx) => {
    await update(tx, id, input.version, { status: 'sent', sentOn: r.sentOn ?? date })
    await audit(tx, actor, 'planned_project.status', 'planned_project', id, { from: r.status, to: 'sent' })
    await emitStatus(tx, actor, r, 'sent')
  })
  return getOne(actor, id)
}

/** Lost, with a reason from the short list; the client stays where it is. */
export async function losePlanned(actor: Actor, id: string, input: { version: number, lostReason?: LostReason | null, lostNote?: string | null }) {
  requireInternal(actor)
  if (!input.lostReason) fail(400, 'lost_reason_required')
  const db = getDb()
  const r = await requireOpen(db, id)
  await db.transaction(async (tx) => {
    await update(tx, id, input.version, { status: 'lost', lostReason: input.lostReason!, lostNote: input.lostNote?.trim() || null })
    await audit(tx, actor, 'planned_project.status', 'planned_project', id, { from: r.status, to: 'lost', reason: input.lostReason })
    await emitStatus(tx, actor, r, 'lost', input.lostReason!)
  })
  return getOne(actor, id)
}

export interface WinInput {
  version: number, areaId: string, ownerId?: string | null, template?: z.input<typeof WinTemplate> | null
  /** v0.37.0: the start date (required when the offer has a service). */
  startDate?: string | null
  /** v0.37.0: also accept this sent quote of the offer, in the same transaction (accounting flag). */
  acceptQuote?: { id: string, version: number } | null
}

/**
 * Won: the real project (draft; client, name, description, currency; the chosen area and owner, by default the client's
 * sales owner) with the estimate as its initial budget — the amount only with the finance permission, else unknown —
 * and the client becomes an active client. One transaction; a repeat returns the same project. With a template (OR-4) the
 * project also gets the template's structure, contract and rules; the planned estimate (hours, and the amount with the
 * finance permission) wins over the template's budget, and a template in another currency brings no prices.
 */
export async function winPlanned(actor: Actor, id: string, input: WinInput, key?: string) {
  requireInternal(actor)
  const db = getDb()
  const first = await getRow(db, id)
  if (first.status === 'won') return getOne(actor, id)
  await requireOpen(db, id)
  await onceByKey(actor.userId, key, `planned.win:${id}`, async tx => winPlannedIn(tx, actor, id, input))
  return getOne(actor, id)
}

/**
 * Winning inside the caller's transaction (also accepting a quote, accounting-invoicing OR-8): returns the new project's
 * id. `agreedAmount` replaces the planned estimate as the project's agreed amount (the quote's net); setting an amount
 * needs the finance permission either way (403 finance_forbidden, and the caller's transaction rolls back).
 */
export async function winPlannedIn(tx: DbOrTx, actor: Actor, id: string, input: WinInput, override?: { agreedAmount: string }) {
  requireInternal(actor)
  const r = await getRow(tx, id)
  if (r.archivedAt || r.status === 'won' || r.status === 'lost') fail(409, 'planned_project_closed')
  const c = await requireClient(tx, r.clientId)
  const ownerId = input.ownerId ?? c.salesOwnerId ?? (actor.kind === 'person' ? actor.userId : null)
  if (!ownerId) fail(400, 'validation_error', { issues: [{ path: 'ownerId', code: 'required' }] })
  const amount = override ? override.agreedAmount : actor.canViewFinance ? r.estimatedAmount : null
  const t = input.template ? WinTemplate.parse(input.template) : null
  // v0.37.0: an offer with a service needs the start date (the project is born dated, never empty).
  const startDate = input.startDate ?? t?.startDate ?? null
  if (r.templateId && !startDate) fail(400, 'start_date_required')
  const serviceId = t?.id ?? r.templateId
  let project: { id: string }
  if (serviceId) {
    // «Prepara el projecte» now (`template`, with its edits) or later (the offer's service: phases and payments only).
    const later = !t
    const p = await plan(tx, actor, serviceId, InstantiateBody.parse({
      name: r.name, areaId: input.areaId, clientId: r.clientId, currency: r.currency, startDate, roles: t?.roles ?? {}, milestones: t?.milestones, tasks: t?.tasks,
    }), { trusted: serviceId === r.templateId }) // the offer's service was checked when it was chosen; whoever wins it may not see it
    // Decision 05: prepared with a start date, the project is active. A v0.23.0 call (no service, no edits) stays a draft.
    const active = !later && !!startDate && (!!r.templateId || !!t?.tasks)
    // The planned estimate wins; what it does not say comes from the template.
    project = { id: await buildFromTemplate(tx, actor, p, {
      areaId: input.areaId, clientId: r.clientId, name: r.name, status: active ? 'active' : 'draft', ownerId: ownerId!, startDate,
      ...(r.description ? { description: r.description, descriptionFormat: 'plain' as const } : { description: p.t.description }),
      ...(amount != null ? { agreedAmount: amount } : {}), ...(r.estimatedMinutes != null ? { budgetMinutes: r.estimatedMinutes } : {}),
    }, { withoutTasks: later }) }
  }
  else {
    project = await insertProject(tx, actor, {
      areaId: input.areaId, clientId: r.clientId, name: r.name, description: r.description, descriptionFormat: 'plain', status: 'draft', ownerId: ownerId!, currency: r.currency,
      agreedAmount: amount, budgetMinutes: r.estimatedMinutes, startDate,
    })
  }
  if (input.acceptQuote) {
    const { acceptQuoteOfWin } = await import('../accounting/quote-actions')
    await acceptQuoteOfWin(tx, actor, input.acceptQuote, r.id, project.id)
  }
  await (await import('../project-payments')).linkAcceptedQuote(tx, project.id, r.id)
  await update(tx, id, input.version, { status: 'won', projectId: project.id })
  await audit(tx, actor, 'planned_project.status', 'planned_project', id, { from: r.status, to: 'won', projectId: project.id, ...(serviceId ? { templateId: serviceId } : {}), ...(input.acceptQuote ? { quoteId: input.acceptQuote.id } : {}) })
  await emitStatus(tx, actor, r, 'won')
  if (c.stage !== 'active') {
    await tx.update(clientAccounts).set({ stage: 'active', stageChangedAt: new Date(), lostReason: null, lostNote: null, version: sql`${clientAccounts.version} + 1`, updatedAt: new Date() })
      .where(eq(clientAccounts.id, c.id))
    await audit(tx, actor, 'client.stage', 'client', c.id, { from: c.stage, to: 'active', plannedProjectId: id })
    await emitStageChanged(tx, actor, c, 'active', null)
  }
  return project.id
}

export async function archivePlanned(actor: Actor, id: string, input: { version: number }) {
  requireInternal(actor)
  const db = getDb()
  const r = await getRow(db, id)
  if (r.archivedAt) fail(409, 'planned_project_closed')
  await db.transaction(async (tx) => {
    await update(tx, id, input.version, { archivedAt: new Date() })
    await audit(tx, actor, 'planned_project.archive', 'planned_project', id)
  })
  return getOne(actor, id)
}

const toCents = (a: string) => BigInt(a.replace('.', ''))
const fromCents = (c: bigint) => { const s = c.toString().padStart(3, '0'); return `${s.slice(0, -2)}.${s.slice(-2)}` }

export interface PipelineValue { totals: { currency: string, amount: string }[], withoutAmount: number }

/** Sum exactly per currency; unknown amounts are counted apart, never as 0. */
export function sumValues(items: { estimatedAmount: string | null, currency: string }[]): PipelineValue {
  const by = new Map<string, bigint>()
  let without = 0
  for (const i of items) {
    if (i.estimatedAmount == null) { without++; continue }
    by.set(i.currency, (by.get(i.currency) ?? 0n) + toCents(i.estimatedAmount))
  }
  return { totals: [...by.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([currency, c]) => ({ currency, amount: fromCents(c) })), withoutAmount: without }
}

/** Open planned projects (idea, sent) of these clients, for the board. */
export async function openPlannedFor(clientIds: string[]) {
  if (!clientIds.length) return []
  return getDb().select({ clientId: plannedProjects.clientId, estimatedAmount: plannedProjects.estimatedAmount, currency: plannedProjects.currency, templateId: plannedProjects.templateId })
    .from(plannedProjects).where(and(inArray(plannedProjects.clientId, clientIds), inArray(plannedProjects.status, ['idea', 'sent']), isNull(plannedProjects.archivedAt)))
}

/** The offers (planned projects) of a project (its origin, v0.37.0). */
export async function offerOfProject(db: DbOrTx, projectId: string) {
  const [r] = await db.select().from(plannedProjects).where(eq(plannedProjects.projectId, projectId))
  return r ?? null
}

/** For the contract (`approvalWhen`): winning this one creates a project with an amount, an outward action for agents. */
export async function plannedHasAmount(id: string | undefined) {
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return false
  const [r] = await getDb().select({ a: plannedProjects.estimatedAmount }).from(plannedProjects).where(eq(plannedProjects.id, id))
  return r?.a != null
}

/** v0.37.0: the offer's service brings amounts (contract prices) — winning it is then an outward action for agents. */
export async function offerServiceHasAmounts(id: string | undefined) {
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return false
  const [r] = await getDb().select({ t: plannedProjects.templateId }).from(plannedProjects).where(eq(plannedProjects.id, id))
  return !!r?.t && (await import('../templates/instantiate')).templateHasAmounts(r.t)
}
