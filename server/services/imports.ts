// Bounded CSV importer (us-diari 03): clients, projects and tasks from one file, never hours or amounts.
// Preview = `preview` (same validation, nothing written). Import = one transaction, all or nothing. Idempotent: each
// row has an external `key`; a key already imported is skipped, never updated or duplicated. Same visibility and
// permission rules as creating each record by hand; audited.
import { inArray, sql } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, type Tx } from '../database'
import { budgetRevisions, clientAccounts, importKeys, projects, tasks, user, workAreas } from '../database/schema'
import { visibleAreaIds } from './access/scope'
import type { Actor } from './access/actor'
import { audit } from './audit'
import { fail } from './errors'
import { notifyTaskAssigned } from './notifications'
import { civilDate, requireVisibleProject } from './projects'
import { getSettings } from './settings'

export const IMPORT_COLUMNS = [
  'type', 'key', 'name', 'description', 'client_key', 'project_key', 'area', 'status', 'start_date', 'due_date',
  'currency', 'contract_type', 'billing_increment', 'budget_hours', 'owner_email', 'assignee_email', 'priority',
  'estimate_hours', 'email', 'phone', 'tax_id', 'legal_name',
] as const
type Column = typeof IMPORT_COLUMNS[number]
type Row = Partial<Record<Column, string>>
const MAX_ROWS = 2000

/** Downloadable template: the header plus one example per entity (fictitious data). */
export function importTemplate() {
  const rows = [
    IMPORT_COLUMNS.join(','),
    'client,c-001,Exemple SL,,,,,active,,,,,,,,,,,hola@exemple.test,+34 600 000 000,B00000000,Exemple Serveis SL',
    'project,p-001,Web nova,Redisseny del web,c-001,,Equip,active,2026-01-15,2026-03-31,EUR,fixed_price,,40,,,,,,,,',
    'project,p-002,Suport mensual,,c-001,,Equip,active,,,EUR,hourly,15,,,,,,,,,',
    'task,t-001,Maqueta de la portada,,,p-001,,ready,,2026-02-10,,,,,,,high,6,,,,',
  ]
  return `${rows.join('\r\n')}\r\n`
}

/** RFC 4180 with a BOM, CRLF or LF, and `,` or `;` (detected from the header). */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '')
  const firstLine = src.slice(0, src.search(/\r?\n|$/))
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ','
  const out: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { field += '"'; i++ }
      else if (c === '"') quoted = false
      else field += c
    }
    else if (c === '"' && field === '') quoted = true
    else if (c === sep) { row.push(field); field = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++
      row.push(field); out.push(row); row = []; field = ''
    }
    else field += c
  }
  if (quoted) fail(400, 'csv_malformed')
  if (field !== '' || row.length) { row.push(field); out.push(row) }
  return out.filter(r => r.some(v => v.trim() !== ''))
}

export interface ImportError { row: number, column: Column | null, code: string }
export interface ImportReport {
  preview: boolean
  rows: number
  created: { clients: number, projects: number, tasks: number }
  skipped: { clients: number, projects: number, tasks: number }
  errors: ImportError[]
}

const date = z.iso.date()
const STATUS = {
  client: ['active', 'inactive'], project: ['draft', 'active', 'on_hold', 'completed', 'archived'],
  task: ['pending', 'ready', 'in_progress', 'blocked', 'in_review', 'done', 'cancelled'],
} as const
const PRIORITY = ['low', 'normal', 'high', 'urgent'] as const
const entityOf = { client: 'clients', project: 'projects', task: 'tasks' } as const
type Entity = keyof typeof entityOf

interface Planned { line: number, type: Entity, key: string, row: Row }

/**
 * Validates every row, then (unless `preview` or any error) writes everything in one transaction. Rows are numbered
 * like a spreadsheet: the header is row 1.
 */
export async function importCsv(actor: Actor, input: { csv: string, preview?: boolean }): Promise<ImportReport> {
  if (actor.role === 'client') fail(403, 'forbidden')
  const table = parseCsv(input.csv)
  if (!table.length) fail(400, 'csv_empty')
  const header = table[0]!.map(h => h.trim().toLowerCase())
  const unknown = header.filter(h => !(IMPORT_COLUMNS as readonly string[]).includes(h))
  if (unknown.length || !header.includes('type') || !header.includes('key') || !header.includes('name')) fail(400, 'csv_header', { unknown, required: ['type', 'key', 'name'] })
  const body = table.slice(1)
  if (body.length > MAX_ROWS) fail(400, 'csv_too_many_rows', { max: MAX_ROWS })

  const errors: ImportError[] = []
  const err = (row: number, column: Column | null, code: string) => errors.push({ row, column, code })
  const planned: Planned[] = []
  const seen = new Set<string>()
  body.forEach((cells, i) => {
    const line = i + 2
    const row = Object.fromEntries(header.map((h, j) => [h, (cells[j] ?? '').trim()]).filter(([, v]) => v !== '')) as Row
    const type = row.type?.toLowerCase() as Entity
    if (!(type in entityOf)) return err(line, 'type', 'invalid_type')
    const key = row.key ?? ''
    if (!key || key.length > 200) return err(line, 'key', 'required')
    if (seen.has(`${type}:${key}`)) return err(line, 'key', 'duplicate_key')
    seen.add(`${type}:${key}`)
    if (!row.name || row.name.length > (type === 'task' ? 300 : 200)) err(line, 'name', 'required')
    if (row.status && !(STATUS[type] as readonly string[]).includes(row.status)) err(line, 'status', 'invalid_value')
    for (const c of ['start_date', 'due_date'] as const) if (row[c] && !date.safeParse(row[c]).success) err(line, c, 'invalid_date')
    if (type === 'project') {
      if (!row.area) err(line, 'area', 'required')
      if (row.currency && !/^[A-Z]{3}$/.test(row.currency)) err(line, 'currency', 'invalid_value')
      if (row.contract_type && !['fixed_price', 'hourly'].includes(row.contract_type)) err(line, 'contract_type', 'invalid_value')
      if (row.billing_increment && !['1', '6', '15', '30'].includes(row.billing_increment)) err(line, 'billing_increment', 'invalid_value')
      if (row.budget_hours && !(Number(row.budget_hours) >= 0)) err(line, 'budget_hours', 'invalid_value')
    }
    if (type === 'task') {
      if (!row.project_key) err(line, 'project_key', 'required')
      if (row.priority && !(PRIORITY as readonly string[]).includes(row.priority)) err(line, 'priority', 'invalid_value')
      if (row.estimate_hours && !(Number(row.estimate_hours) >= 0)) err(line, 'estimate_hours', 'invalid_value')
    }
    if (type === 'client' && row.email && !z.email().safeParse(row.email).success) err(line, 'email', 'invalid_value')
    planned.push({ line, type, key, row })
  })

  const db = getDb()
  const run = async (tx: Tx) => {
    // One import at a time: a concurrent re-import of the same file waits, then sees the keys and skips them.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('whitespring.import'))`)
    const existing = new Map<string, string>()
    if (planned.length) {
      const keys = await tx.select().from(importKeys).where(inArray(importKeys.externalKey, [...new Set([...planned.map(p => p.key), ...planned.flatMap(p => [p.row.client_key, p.row.project_key].filter(Boolean) as string[])])]))
      for (const k of keys) existing.set(`${k.entityType}:${k.externalKey}`, k.resourceId)
    }
    const areas = await tx.select({ id: workAreas.id, name: workAreas.name, kind: workAreas.kind, archivedAt: workAreas.archivedAt }).from(workAreas)
      .where(sql`${workAreas.id} in (${visibleAreaIds(actor)})`)
    const emails = [...new Set(planned.flatMap(p => [p.row.owner_email, p.row.assignee_email]).filter(Boolean).map(e => e!.toLowerCase()))]
    const people = emails.length
      ? await tx.select({ id: user.id, email: user.email, kind: user.kind, role: user.role, banned: user.banned }).from(user).where(inArray(sql`lower(${user.email})`, emails))
      : []
    const person = (email: string) => people.find(u => u.email.toLowerCase() === email.toLowerCase() && (u.role === 'admin' || u.role === 'member') && !u.banned)
    const settings = await getSettings(tx)
    const report: ImportReport = { preview: !!input.preview, rows: body.length, created: { clients: 0, projects: 0, tasks: 0 }, skipped: { clients: 0, projects: 0, tasks: 0 }, errors }
    const ids = new Map(existing) // type:key → id, including rows created in this run
    const todo = planned.filter((p) => {
      if (!existing.has(`${p.type}:${p.key}`)) return true
      report.skipped[entityOf[p.type]]++
      return false
    })
    const willExist = (type: Entity, key: string) => ids.has(`${type}:${key}`) || todo.some(p => p.type === type && p.key === key)

    // Cross-row checks (references, areas, people) before writing anything.
    for (const p of todo) {
      const r = p.row
      if (p.type === 'project') {
        const area = areas.find(a => (r.area!.toLowerCase() === 'personal' ? a.kind === 'personal' : a.kind === 'business' && a.name.toLowerCase() === r.area!.toLowerCase()))
        if (r.area && !area) err(p.line, 'area', 'invalid_area')
        else if (area?.archivedAt) err(p.line, 'area', 'area_archived')
        if (r.client_key && !willExist('client', r.client_key)) err(p.line, 'client_key', 'unknown_reference')
        if (r.owner_email && person(r.owner_email)?.kind !== 'person') err(p.line, 'owner_email', 'invalid_user')
        if (!r.owner_email && actor.kind !== 'person') err(p.line, 'owner_email', 'required')
      }
      if (p.type === 'task') {
        if (r.project_key && !willExist('project', r.project_key)) err(p.line, 'project_key', 'unknown_reference')
        else if (r.project_key && existing.has(`project:${r.project_key}`)) {
          const visible = await requireVisibleProject(actor, existing.get(`project:${r.project_key}`)!, tx).then(() => true, () => false)
          if (!visible) err(p.line, 'project_key', 'unknown_reference')
        }
        if (r.assignee_email && !person(r.assignee_email)) err(p.line, 'assignee_email', 'invalid_user')
      }
    }
    errors.sort((a, b) => a.row - b.row)
    if (errors.length || input.preview) {
      for (const p of todo) report.created[entityOf[p.type]]++
      return { report, assigned: [] as typeof tasks.$inferSelect[] }
    }

    const remember = async (type: Entity, key: string, id: string) => {
      ids.set(`${type}:${key}`, id)
      await tx.insert(importKeys).values({ entityType: type, externalKey: key, resourceId: id, createdBy: actor.userId })
      report.created[entityOf[type]]++
    }
    const assigned: typeof tasks.$inferSelect[] = []
    for (const type of ['client', 'project', 'task'] as const) {
      for (const p of todo.filter(x => x.type === type)) {
        const r = p.row
        if (type === 'client') {
          const [c] = await tx.insert(clientAccounts).values({
            name: r.name!, legalName: r.legal_name ?? null, taxId: r.tax_id ?? null, email: r.email ?? null, phone: r.phone ?? null,
            status: (r.status as 'active' | 'inactive') ?? 'active', notes: r.description ?? null,
          }).returning({ id: clientAccounts.id })
          await audit(tx, actor, 'client.create', 'client', c!.id, { source: 'import', key: p.key })
          await remember(type, p.key, c!.id)
        }
        if (type === 'project') {
          const area = areas.find(a => (r.area!.toLowerCase() === 'personal' ? a.kind === 'personal' : a.kind === 'business' && a.name.toLowerCase() === r.area!.toLowerCase()))!
          const hourly = r.contract_type === 'hourly' && area.kind === 'business'
          const [row] = await tx.insert(projects).values({
            areaId: area.id, clientId: r.client_key ? ids.get(`client:${r.client_key}`)! : null, name: r.name!, description: r.description ?? null, descriptionFormat: 'plain',
            status: (r.status as typeof projects.$inferInsert.status) ?? 'active', ownerId: r.owner_email ? person(r.owner_email)!.id : actor.userId,
            startDate: r.start_date ?? null, dueDate: r.due_date ?? null, currency: r.currency ?? settings.currency,
            contractType: hourly ? 'hourly' : 'fixed_price', billingIncrementMinutes: hourly && r.billing_increment ? Number(r.billing_increment) : 1,
          }).returning({ id: projects.id })
          await tx.insert(budgetRevisions).values({
            projectId: row!.id, revision: 1, agreedAmount: null, budgetMinutes: r.budget_hours ? Math.round(Number(r.budget_hours) * 60) : null,
            effectiveDate: r.start_date ?? civilDate(settings.timezone), reason: 'initial', createdBy: actor.userId,
          })
          await audit(tx, actor, 'project.create', 'project', row!.id, { source: 'import', key: p.key })
          await remember(type, p.key, row!.id)
        }
        if (type === 'task') {
          const [t] = await tx.insert(tasks).values({
            projectId: ids.get(`project:${r.project_key}`)!, title: r.name!, description: r.description ?? null, descriptionFormat: 'plain',
            status: (r.status as typeof tasks.$inferInsert.status) ?? 'pending', priority: (r.priority as typeof tasks.$inferInsert.priority) ?? 'normal',
            assigneeId: r.assignee_email ? person(r.assignee_email)!.id : null,
            estimateMinutes: r.estimate_hours ? Math.round(Number(r.estimate_hours) * 60) : null, dueDate: r.due_date ?? null,
          }).returning()
          if (t!.assigneeId) assigned.push(t!)
          await remember(type, p.key, t!.id)
        }
      }
    }
    await audit(tx, actor, 'import.csv', 'import', crypto.randomUUID(), { rows: report.rows, created: report.created, skipped: report.skipped })
    return { report, assigned }
  }

  const { report, assigned } = await db.transaction(run)
  if (report.errors.length && !report.preview) fail(400, 'import_invalid', { report })
  // Notifications only after the commit, so nothing points to rows that were rolled back.
  for (const t of assigned) await notifyTaskAssigned(actor, t)
  return report
}

