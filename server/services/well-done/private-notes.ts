// Private notes (well-done 01, v0.49.0). They arrive encrypted and leave encrypted: the browser holds the key, and the
// server only keeps it locked. Nothing here may log, audit or export a note.
import { and, desc, eq, inArray, lt, sql } from 'drizzle-orm'
import type { LockedKey } from '../../../shared/utils/well-done'
import { getDb } from '../../database'
import { account, privateNotes as notes, privateVaults as vaults } from '../../database/schema'
import { requireTeamPerson, type Actor } from '../access/actor'
import { getAuth } from '../auth'
import { fail, notFound } from '../errors'

const vaultFields = { id: vaults.id, byPassword: vaults.byPassword, byRecovery: vaults.byRecovery, version: vaults.version }
const noteFields = { id: notes.id, ciphertext: notes.ciphertext, version: notes.version, createdAt: notes.createdAt }

const ownVault = (actor: Actor) => getDb().select({ id: vaults.id }).from(vaults).where(eq(vaults.userId, actor.userId))
const ownNote = (actor: Actor, id: string) => and(eq(notes.id, id), inArray(notes.vaultId, ownVault(actor)))

export async function getVault(actor: Actor) {
  requireTeamPerson(actor)
  const [vault] = await getDb().select(vaultFields).from(vaults).where(eq(vaults.userId, actor.userId))
  return vault ?? null
}

/** A key locked with a mistyped password would not open at the next sign-in, so the password is checked first. */
async function requirePassword(actor: Actor, password: string) {
  const [credential] = await getDb().select({ hash: account.password }).from(account).where(and(eq(account.userId, actor.userId), eq(account.providerId, 'credential')))
  const { password: passwords } = await getAuth().$context
  if (!credential?.hash || !await passwords.verify({ hash: credential.hash, password })) fail(403, 'wrong_password')
}

export async function saveVault(actor: Actor, { password, byPassword, byRecovery, version }: { password: string, byPassword: LockedKey, byRecovery: LockedKey, version?: number }) {
  requireTeamPerson(actor)
  await requirePassword(actor, password)
  const db = getDb()
  if (version === undefined) {
    const [created] = await db.insert(vaults).values({ userId: actor.userId, byPassword, byRecovery }).onConflictDoNothing({ target: vaults.userId }).returning(vaultFields)
    return created ?? fail(409, 'vault_exists')
  }
  const [saved] = await db.update(vaults).set({ byPassword, byRecovery, version: version + 1, updatedAt: new Date() })
    .where(and(eq(vaults.userId, actor.userId), eq(vaults.version, version))).returning(vaultFields)
  return saved ?? fail(409, 'stale')
}

export async function deleteVault(actor: Actor) {
  requireTeamPerson(actor)
  await getDb().delete(vaults).where(eq(vaults.userId, actor.userId))
  return { ok: true as const }
}

export async function listNotes(actor: Actor) {
  requireTeamPerson(actor)
  return getDb().select(noteFields).from(notes).where(inArray(notes.vaultId, ownVault(actor))).orderBy(desc(notes.createdAt), desc(notes.id))
}

export async function createNote(actor: Actor, { id, vaultId, ciphertext }: { id: string, vaultId: string, ciphertext: string }) {
  requireTeamPerson(actor)
  return getDb().transaction(async (tx) => {
    // Another tab may have started again with another key: this text would never open.
    const [vault] = await tx.select({ id: vaults.id }).from(vaults).where(and(eq(vaults.id, vaultId), eq(vaults.userId, actor.userId))).for('key share')
    if (!vault) fail(409, 'vault_changed')
    await tx.insert(notes).values({ id, vaultId, ciphertext }).onConflictDoNothing({ target: notes.id })
    const [note] = await tx.select(noteFields).from(notes).where(and(eq(notes.id, id), eq(notes.vaultId, vaultId)))
    return note ?? notFound()
  })
}

export async function updateNote(actor: Actor, id: string, { ciphertext, version }: { ciphertext: string, version: number }) {
  requireTeamPerson(actor)
  const db = getDb()
  const [saved] = await db.update(notes).set({ ciphertext, version: version + 1, updatedAt: new Date() }).where(and(ownNote(actor, id), eq(notes.version, version))).returning(noteFields)
  if (saved) return saved
  const [exists] = await db.select({ id: notes.id }).from(notes).where(ownNote(actor, id))
  return exists ? fail(409, 'stale') : notFound()
}

export async function deleteNote(actor: Actor, id: string) {
  requireTeamPerson(actor)
  const [deleted] = await getDb().delete(notes).where(ownNote(actor, id)).returning({ id: notes.id })
  if (!deleted) notFound()
  return { ok: true as const }
}

/** As `nextCardToShow`: which one, because what it says only its person's browser knows. */
export async function nextNoteToShow(actor: Actor, today: string, keptBefore: Date) {
  const [note] = await getDb().select({ id: notes.id, shownOn: notes.shownOn, since: notes.createdAt }).from(notes)
    .where(and(inArray(notes.vaultId, ownVault(actor)), lt(notes.createdAt, keptBefore)))
    .orderBy(sql`${notes.shownOn} is not distinct from ${today}::date desc`, sql`${notes.shownOn} nulls first`, notes.createdAt, notes.id).limit(1)
  return note ?? null
}
export const markNoteShown = (actor: Actor, id: string, today: string) => getDb().update(notes).set({ shownOn: today }).where(ownNote(actor, id))
