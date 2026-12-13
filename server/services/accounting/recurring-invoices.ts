// Sales contracts are independent of quotes and month closes. Only an explicit, versioned
// authorization by an accountant can turn a draft schedule into automatic issuance or delivery.
import { and, asc, count, desc, eq, inArray, lte, sql } from 'drizzle-orm'
import { z } from 'zod'
import { fromCents, toCents } from '../../../shared/utils/money'
import { snapshot, type DbOrTx, type Tx } from '../../database'
import { clientAccounts, invoices, legalEntities, recurringInvoicePeriods as periods, recurringInvoices as contracts, taxExemptions, taxRates } from '../../database/schema'
import { dateOnly, id, positiveMoney, text, version } from '../../utils/schemas'
import { actsAsAssistant, loadActor, type Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { discard } from '../files'
import { onceByKey } from '../idempotency'
import { smtpConfig } from '../mail'
import { requireAccounting } from './access'
import { dec2, resolveLines, today } from './documents'
import { periodFor } from './recurring-calendar'
import { draftMode, lockRecurringAccess } from './recurring-invoice-access'
import { nextExecution, processRecurringInvoice } from './recurring-invoice-job'
import { recurringNotice } from './recurring-invoice-notices'
import { billingRecipient } from './send'

const date = dateOnly.refine(s => s >= '1900-01-01' && s <= '2200-12-31')
const term = {
  count: z.number().int().min(1).max(1000).nullish().meta({ description: 'Total service periods including skipped periods. Mutually exclusive with endOn.' }),
  endOn: date.nullish().meta({ description: 'Last service day, inclusive. Omit both endOn and count for an open-ended contract.' }),
}
const tax = { taxRateId: id.nullish(), taxExemptionId: id.nullish() }
const fee = { description: text(500), amount: positiveMoney }

export const RecurringInvoiceInput = z.strictObject({
  clientId: id, legalEntityId: id, ...fee, ...term, ...tax,
  startOn: date.meta({ description: 'First day not yet billed. Past installments become drafts only.' }),
  unit: z.enum(['week', 'month']).default('month'), every: z.number().int().min(1).max(24).default(1),
  alignment: z.enum(['anniversary', 'calendar']).default('anniversary').meta({ description: 'calendar starts at the first of the month, prorating any partial first month' }),
  timing: z.enum(['advance', 'arrears']).default('advance').meta({ description: 'First day of service or day after the last covered day' }),
}).refine(r => !r.endOn || (!r.count && r.startOn <= r.endOn), { path: ['endOn'], message: 'Invalid contract term' })
  .refine(r => r.unit === 'month' || r.alignment === 'anniversary', { path: ['alignment'], message: 'Calendar alignment requires months' })
  .refine(r => !r.taxRateId || !r.taxExemptionId, { path: ['taxExemptionId'], message: 'Use either a rate or an exemption' })

export const RecurringInvoiceQuery = z.object({
  clientId: id.optional(), legalEntityId: id.optional(), status: z.enum(['active', 'paused', 'completed', 'cancelled']).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(), offset: z.coerce.number().int().min(0).max(2147483647).optional(),
})

export const RecurringInvoiceAction = z.strictObject({
  ...version.shape,
  action: z.enum(['pause', 'resume', 'skip', 'cancel', 'run', 'update', 'extra', 'authorize']),
  ...term, ...tax, amount: positiveMoney.optional(),
  extra: z.strictObject(fee).nullish().meta({ description: 'extra: add once to the next period (always reviewed manually), or null to remove' }),
  mode: z.enum(['draft', 'issue', 'send']).optional().meta({ description: 'authorize: draft disables automation, issue numbers invoices, send also queues the PDF' }),
  email: z.email().max(254).optional().meta({ description: 'authorize send: confirm the current recipient exactly' }),
}).refine(a => {
  // Keep a flat object for MCP without silently accepting parameters for a different action.
  const changesTerms = [a.count, a.endOn, a.amount, a.taxRateId, a.taxExemptionId].some(v => v !== undefined)
  if (changesTerms !== (a.action === 'update') || (a.extra !== undefined) !== (a.action === 'extra')) return false
  if ((a.mode !== undefined) !== (a.action === 'authorize') || (a.email !== undefined) !== (a.mode === 'send')) return false
  return !(a.count && a.endOn) && !(a.taxRateId && a.taxExemptionId)
}, { message: 'Missing or conflicting action parameters' })

type Action = z.output<typeof RecurringInvoiceAction>
type Input = z.output<typeof RecurringInvoiceInput>
type Row = typeof contracts.$inferSelect

function forecast(schedule: Input, index: number) {
  return [index, index + 1, index + 2].map(i => periodFor(schedule, i)).filter(p => p !== null)
}

async function prepare(db: DbOrTx, input: Input, lock = false, index = 0) {
  const q = db.select().from(legalEntities).where(eq(legalEntities.id, input.legalEntityId))
  const [entity] = await (lock ? q.for('share') : q)
  if (!entity?.active) fail(400, 'invalid_legal_entity')
  const [client] = await db.select().from(clientAccounts).where(eq(clientAccounts.id, input.clientId))
  if (client?.status !== 'active') fail(400, 'invalid_client')
  const upcoming = forecast(input, index)
  if (!upcoming.length) fail(400, 'invalid_date_range')
  const currency = entity!.currency
  const [line] = await resolveLines(db, { entity: entity!, client: client!, currency, date: upcoming[0]!.issueOn }, [{
    description: input.description, quantity: '1', unitPrice: input.amount, taxRateId: input.taxRateId, taxExemptionId: input.taxExemptionId,
  }], null)
  return { preview: { currency, recipient: billingRecipient(client), upcoming }, taxRateId: line!.taxRateId, taxExemptionId: line!.taxExemptionId, taxPercent: line!.taxPercent }
}

export async function previewRecurringInvoice(actor: Actor, input: Input) {
  requireAccounting(actor)
  return snapshot(async (db) => {
    const { preview, taxRateId, taxExemptionId, taxPercent } = await prepare(db, input)
    const [tax] = taxRateId ? await db.select({ name: taxRates.name }).from(taxRates).where(eq(taxRates.id, taxRateId))
      : taxExemptionId ? await db.select({ name: taxExemptions.label }).from(taxExemptions).where(eq(taxExemptions.id, taxExemptionId)) : []
    return { ...preview, taxName: tax?.name ?? null, taxPercent }
  })
}

export async function createRecurringInvoice(actor: Actor, input: Input, key?: string) {
  requireAccounting(actor)
  return onceByKey(actor.userId, key, 'recurring_invoice.create', async (tx) => {
    await lockRecurringAccess(tx)
    requireAccounting(await loadActor(actor.userId, tx))
    const { preview, taxRateId, taxExemptionId } = await prepare(tx, input, true)
    const [row] = await tx.insert(contracts).values({
      clientId: input.clientId, legalEntityId: input.legalEntityId, description: input.description, amount: input.amount,
      startOn: input.startOn, unit: input.unit, every: input.every, timing: input.timing, alignment: input.alignment,
      count: input.count, endOn: input.endOn, taxRateId, taxExemptionId, currency: preview.currency,
      createdBy: actor.userId, nextOn: preview.upcoming[0]!.issueOn,
    }).returning()
    await audit(tx, actor, 'recurring_invoice.create', 'recurring_invoice', row!.id, { legalEntityId: input.legalEntityId, nextOn: row!.nextOn })
    return detail(tx, row!.id)
  })
}

// Rank per contract to fetch one bounded history for the whole page. Read the live invoice
// rather than keeping a second version of document state or delivery dates.
async function histories(db: DbOrTx, ids: string[]) {
  const ranked = db.select({
    owner: periods.recurringInvoiceId, startOn: periods.startOn, endOn: periods.endOn, issueOn: periods.issueOn,
    invoiceId: periods.invoiceId, skipped: periods.skipped,
    position: sql<number>`row_number() over (partition by ${periods.recurringInvoiceId} order by ${periods.periodIndex} desc)`.as('position'),
  }).from(periods).where(inArray(periods.recurringInvoiceId, ids)).as('ranked')
  const rows = await db.select({
    owner: ranked.owner, startOn: ranked.startOn, endOn: ranked.endOn, issueOn: ranked.issueOn,
    invoiceId: ranked.invoiceId, number: invoices.number, sentAt: invoices.sentAt,
    status: sql<'draft' | 'issued' | 'cancelled' | 'skipped' | 'deleted'>`case when ${ranked.skipped} then 'skipped' else coalesce(${invoices.status}, 'deleted') end`,
  }).from(ranked).leftJoin(invoices, eq(invoices.id, ranked.invoiceId)).where(lte(ranked.position, 50)).orderBy(asc(ranked.position))
  const byOwner = new Map<string, Omit<typeof rows[number], 'owner'>[]>()
  for (const { owner, ...item } of rows) {
    if (!byOwner.has(owner)) byOwner.set(owner, [])
    byOwner.get(owner)!.push(item)
  }
  return byOwner
}

function resources(db: DbOrTx) {
  return db.select({
    rateName: taxRates.name, taxPercent: taxRates.percent, exemption: taxExemptions.label,
    row: contracts, clientName: clientAccounts.name, entityName: legalEntities.name, billingEmail: clientAccounts.billingEmail, email: clientAccounts.email,
  }).from(contracts).innerJoin(clientAccounts, eq(contracts.clientId, clientAccounts.id)).innerJoin(legalEntities, eq(contracts.legalEntityId, legalEntities.id))
    .leftJoin(taxRates, eq(contracts.taxRateId, taxRates.id)).leftJoin(taxExemptions, eq(contracts.taxExemptionId, taxExemptions.id))
}

/** Billing may finish before the service does. A prepaid, complete period can be extended
 * on the same calendar. A shortened last period needs a new start to avoid a coverage gap. */
function canExtend(row: Row, day: string) {
  if (row.status !== 'completed' || row.timing !== 'advance' || !row.periodIndex) return false
  const last = periodFor(row, row.periodIndex - 1)
  return !!last && last.endOn >= day && last.endOn === periodFor({ ...row, endOn: null }, row.periodIndex - 1)?.endOn
}

function nextInstallments(row: Row) {
  const upcoming = row.nextOn ? forecast(row, row.periodIndex) : []
  const nextNetTotal = upcoming[0] ? fromCents(toCents(upcoming[0].amount) + toCents(row.extra?.amount ?? '0')) : null
  return { upcoming, nextNetTotal }
}

async function views(db: DbOrTx, rows: Awaited<ReturnType<typeof resources>>) {
  const day = await today(db)
  const history = await histories(db, rows.map(({ row }) => row.id))
  return rows.map(({ row: r, clientName, entityName, rateName, exemption, taxPercent, ...client }) => ({
    id: r.id, clientId: r.clientId, clientName, legalEntityId: r.legalEntityId, entityName, description: r.description,
    taxName: rateName ?? exemption, taxPercent,
    currency: r.currency, amount: r.amount, taxRateId: r.taxRateId, taxExemptionId: r.taxExemptionId,
    startOn: r.startOn, endOn: r.endOn, count: r.count, unit: r.unit, every: r.every, timing: r.timing, alignment: r.alignment,
    status: r.status, mode: r.mode, nextOn: r.nextOn, extra: r.extra, error: r.error, version: r.version,
    recipient: billingRecipient(client), authorizedEmail: r.authorizedEmail, mailAvailable: !!smtpConfig(),
    ...nextExecution(r, day), canExtend: canExtend(r, day), canRun: r.status === 'active' && !!r.nextOn && r.nextOn <= day,
    ...nextInstallments(r), history: history.get(r.id) ?? [],
  }))
}

async function detail(db: DbOrTx, contractId: string) {
  const rows = await resources(db).where(eq(contracts.id, contractId))
  if (!rows.length) notFound()
  return (await views(db, rows))[0]!
}

export async function getRecurringInvoice(actor: Actor, contractId: string) {
  requireAccounting(actor)
  return snapshot(db => detail(db, contractId))
}

export async function listRecurringInvoices(actor: Actor, f: z.output<typeof RecurringInvoiceQuery> = {}) {
  requireAccounting(actor)
  return snapshot(async (db) => {
    const where = and(
      f.clientId ? eq(contracts.clientId, f.clientId) : undefined,
      f.legalEntityId ? eq(contracts.legalEntityId, f.legalEntityId) : undefined,
      f.status ? eq(contracts.status, f.status) : undefined,
    )
    const [total] = await db.select({ value: count() }).from(contracts).where(where)
    const rows = await resources(db).where(where).orderBy(asc(contracts.nextOn), desc(contracts.createdAt), asc(contracts.id))
      .limit(f.limit ?? 50).offset(f.offset ?? 0)
    return { items: await views(db, rows), total: total!.value }
  })
}

/** A pause forgives past installments on resume. Preserve an explicit history row for every omission. */
async function advance(tx: Tx, row: Row, resume: boolean): Promise<Partial<Row>> {
  if (row.status !== (resume ? 'paused' : 'active')) fail(409, 'recurring_state')
  const day = await today(tx)
  let periodIndex = row.periodIndex
  const skipped: (typeof periods.$inferInsert)[] = []
  let period = periodFor(row, periodIndex)
  while (period && (resume ? period.issueOn < day : periodIndex === row.periodIndex)) {
    skipped.push({ ...period, recurringInvoiceId: row.id, periodIndex, skipped: true })
    period = periodFor(row, ++periodIndex)
  }
  for (let i = 0; i < skipped.length; i += 500) await tx.insert(periods).values(skipped.slice(i, i + 500))
  if (!period) await recurringNotice(tx, row, 'completed')
  return {
    periodIndex, status: period ? 'active' : 'completed', nextOn: period?.issueOn ?? null,
    extra: skipped.length ? null : row.extra,
  }
}

async function change(tx: Tx, actor: Actor, row: Row, a: Action): Promise<Partial<Row>> {
  switch (a.action) {
    case 'authorize': {
      if (!a.mode) fail(409, 'recurring_state')
      if (a.mode === 'draft') return { ...draftMode, authorizedBy: actor.userId }
      const { preview, taxPercent } = await prepare(tx, row, true, row.periodIndex)
      if (!row.taxRateId && !row.taxExemptionId) fail(409, 'tax_required')
      if (a.mode === 'send') {
        if (!smtpConfig()) fail(409, 'mail_unavailable')
        if (!a.email || a.email !== preview.recipient) fail(409, 'recipient_changed')
      }
      return {
        mode: a.mode, authorizedBy: actor.userId, authorizedTaxPercent: taxPercent,
        authorizedEmail: a.mode === 'send' ? preview.recipient : null,
      }
    }
    case 'update': {
      const amount = a.amount ?? row.amount
      const endOn = a.endOn === undefined ? row.endOn : a.endOn
      const count = a.count === undefined ? row.count : a.count
      if (endOn && count) fail(400, 'invalid_date_range')
      const updated = { ...row, amount, endOn, count }
      if (a.taxRateId !== undefined || a.taxExemptionId !== undefined) {
        updated.taxRateId = a.taxRateId ?? null
        updated.taxExemptionId = a.taxExemptionId ?? null
      }
      const { preview, taxRateId, taxExemptionId } = await prepare(tx, updated, true, row.periodIndex)
      return {
        ...draftMode, authorizedBy: actor.userId, amount, endOn, count, taxRateId, taxExemptionId,
        nextOn: preview.upcoming[0]!.issueOn, status: row.status === 'completed' ? 'active' : row.status,
      }
    }
    case 'extra':
      return { extra: a.extra ? { description: a.extra.description, amount: dec2(a.extra.amount) } : null }
    case 'pause':
      if (row.status !== 'active') fail(409, 'recurring_state')
      return { status: 'paused' }
    case 'resume':
    case 'skip':
      return advance(tx, row, a.action === 'resume')
    case 'cancel':
      return { ...draftMode, status: 'cancelled', authorizedBy: null, nextOn: null, extra: null }
    default:
      return fail(409, 'recurring_state')
  }
}

export async function actRecurringInvoice(actor: Actor, contractId: string, input: Action, key?: string) {
  requireAccounting(actor)
  if (actor.kind !== 'person' || actsAsAssistant(actor)) fail(403, 'approval_required')
  const written: string[] = []
  try {
    return await onceByKey(actor.userId, key, `recurring_invoice.${input.action}:${contractId}`, async (tx) => {
      await lockRecurringAccess(tx)
      const currentActor = await loadActor(actor.userId, tx)
      requireAccounting(currentActor)
      if (currentActor.kind !== 'person') fail(403, 'approval_required')
      const [current] = await tx.select().from(contracts).where(eq(contracts.id, contractId)).for('update')
      const row = current ?? notFound()
      if (row.version !== input.version) fail(409, 'stale')
      if (!row.nextOn && !(input.action === 'update' && canExtend(row, await today(tx)))) fail(409, 'recurring_state')
      if (input.action === 'run') {
        await processRecurringInvoice(tx, row, await today(tx), written)
      }
      else {
        const patch = await change(tx, actor, row, input)
        await tx.update(contracts).set({ ...patch, version: row.version + 1, updatedAt: new Date(), error: null }).where(eq(contracts.id, contractId))
      }
      await audit(tx, actor, `recurring_invoice.${input.action}`, 'recurring_invoice', contractId, {
        version: row.version, periodIndex: row.periodIndex, mode: input.mode ?? row.mode,
      })
      return detail(tx, contractId)
    })
  }
  catch (err) {
    await Promise.all(written.map(discard))
    throw err
  }
}
