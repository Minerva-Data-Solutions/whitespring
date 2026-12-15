// Employees of an issuing company (v0.41.0, payroll-dividends 2): who a payroll is for. Anyone with the accounting flag,
// agents included, reads and manages them directly (a register, nothing outward). Personal identifiers (NIA, identity
// document, CASS number, IBAN) travel only with the flag and are never audited: the audit says which fields changed.
// `userId` links an internal person of the team and gives no access. Archived with `active = false`, never deleted.
import { and, asc, eq } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, type DbOrTx } from '../../database'
import { employees, legalEntities, user } from '../../database/schema'
import type { Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { onceByKey } from '../idempotency'
import { dateOnly, optText, text } from '../../utils/schemas'
import { requireAccounting } from './access'
import { Iban } from './config'

export const EmployeeInput = z.object({
  name: text(200).meta({ description: 'Full name, as on the payroll' }),
  nia: optText(50).meta({ description: 'NIA (número d\'identificació administrativa)' }),
  idDocument: optText(50).meta({ description: 'Identity document number (passport, DNI…)' }),
  cassNumber: optText(50).meta({ description: 'CASS affiliation number' }),
  iban: Iban.nullish().meta({ description: 'Where the salary is paid; spaces are removed and the check digits verified' }),
  email: z.email().nullish(),
  startedOn: dateOnly.nullish().meta({ description: 'First day of employment' }),
  endedOn: dateOnly.nullish().meta({ description: 'Last day of employment (on or after `startedOn`)' }),
  userId: z.string().min(1).max(100).nullish().meta({ description: 'The person of the team this employee is (an internal person; 400 invalid_user). Only a link: it gives no access' }),
  notes: optText(5000).meta({ description: 'Internal notes' }),
})
export const EmployeePatch = EmployeeInput.partial().extend({
  active: z.boolean().optional().meta({ description: 'false archives it: no new payrolls, the existing ones keep it' }),
  version: z.number().int().positive().meta({ description: 'The current `version`; 409 stale if it changed since' }),
})

const columns = {
  id: employees.id, legalEntityId: employees.legalEntityId, name: employees.name, nia: employees.nia, idDocument: employees.idDocument,
  cassNumber: employees.cassNumber, iban: employees.iban, email: employees.email, startedOn: employees.startedOn, endedOn: employees.endedOn,
  userId: employees.userId, notes: employees.notes, active: employees.active, version: employees.version,
  createdAt: employees.createdAt, updatedAt: employees.updatedAt,
}

/** A link to a person of the team (decision 16): an internal, not banned person; else 400 invalid_user. */
export async function assertInternalPerson(db: DbOrTx, userId: string | null | undefined) {
  if (!userId) return
  const [u] = await db.select({ kind: user.kind, role: user.role, banned: user.banned }).from(user).where(eq(user.id, userId))
  if (!u || u.kind !== 'person' || (u.role !== 'admin' && u.role !== 'member') || u.banned) fail(400, 'invalid_user')
}

/** The company exists, else 404. */
export async function assertCompany(db: DbOrTx, legalEntityId: string) {
  const [e] = await db.select({ id: legalEntities.id }).from(legalEntities).where(eq(legalEntities.id, legalEntityId))
  if (!e) notFound()
}

function checkDates(startedOn: string | null | undefined, endedOn: string | null | undefined) {
  if (startedOn && endedOn && endedOn < startedOn) fail(400, 'validation_error', { issues: [{ path: ['endedOn'], message: 'before startedOn' }] })
}

export async function listEmployees(actor: Actor, legalEntityId: string, f: { active?: boolean } = {}) {
  requireAccounting(actor)
  await assertCompany(getDb(), legalEntityId)
  return getDb().select(columns).from(employees)
    .where(and(eq(employees.legalEntityId, legalEntityId), f.active === undefined ? undefined : eq(employees.active, f.active)))
    .orderBy(asc(employees.name), asc(employees.id))
}

export async function createEmployee(actor: Actor, legalEntityId: string, input: z.output<typeof EmployeeInput>, key?: string) {
  requireAccounting(actor)
  return onceByKey(actor.userId, key, 'employees.create', async (tx) => {
    await assertCompany(tx, legalEntityId)
    checkDates(input.startedOn, input.endedOn)
    await assertInternalPerson(tx, input.userId)
    const [row] = await tx.insert(employees).values({ ...input, legalEntityId }).returning(columns)
    // Never the personal data: which company and whether it is linked to a person.
    await audit(tx, actor, 'employee.create', 'employee', row!.id, { legalEntityId, linked: !!row!.userId })
    return row!
  })
}

export async function updateEmployee(actor: Actor, employeeId: string, patch: z.output<typeof EmployeePatch>) {
  requireAccounting(actor)
  const { version, ...set } = patch
  return getDb().transaction(async (tx) => {
    const [cur] = await tx.select(columns).from(employees).where(eq(employees.id, employeeId)).for('update')
    if (!cur) notFound()
    if (cur!.version !== version) fail(409, 'stale')
    checkDates(set.startedOn === undefined ? cur!.startedOn : set.startedOn, set.endedOn === undefined ? cur!.endedOn : set.endedOn)
    if (set.userId !== undefined && set.userId !== cur!.userId) await assertInternalPerson(tx, set.userId)
    const [row] = await tx.update(employees).set({ ...set, version: version + 1, updatedAt: new Date() }).where(eq(employees.id, employeeId)).returning(columns)
    const action = set.active === false && cur!.active ? 'archive' : set.active === true && !cur!.active ? 'restore' : 'update'
    await audit(tx, actor, `employee.${action}`, 'employee', employeeId, { fields: Object.keys(set) })
    return row!
  })
}

/** An active employee of the company, held `FOR SHARE` (archiving it meanwhile waits), else 400 invalid_employee. */
export async function usableEmployee(tx: DbOrTx, employeeId: string, legalEntityId?: string) {
  const [e] = await tx.select({ id: employees.id, legalEntityId: employees.legalEntityId, name: employees.name, active: employees.active })
    .from(employees).where(eq(employees.id, employeeId)).for('share')
  if (!e || !e.active || (legalEntityId && e.legalEntityId !== legalEntityId)) fail(400, 'invalid_employee')
  return e!
}
