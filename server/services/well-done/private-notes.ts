// Private notes (well-done 01, v0.49.0). They arrive encrypted and leave encrypted: the browser holds the key, and the
// server only keeps it locked. Nothing here may log, audit or export a note.
import { and, desc, eq, inArray, lt } from 'drizzle-orm'
import type { LockedKey } from '../../../shared/utils/well-done'
import { getDb, type DbOrTx, type Tx } from '../../database'
import { account, privateNotes as notes, privateVaults as vaults } from '../../database/schema'
import { requireTeamPerson, type Actor } from '../access/actor'
import { getAuth } from '../auth'
import { fail, notFound } from '../errors'
import { inTurn } from './turn'

const vaultFields = { id: vaults.id, byPassword: vaults.byPassword, byRecovery: vaults.byRecovery, version: vaults.version }
const noteFields = { id: notes.id, ciphertext: notes.ciphertext, version: notes.version, createdAt: notes.createdAt }

const ownVault = (actor: Actor) => getDb().select({ id: vaults.id }).from(vaults).where(eq(vaults.userId, actor.userId))
const ownNote = (actor: Actor, id: string) => and(eq(notes.id, id), inArray(notes.vaultId, ownVault(actor)))

export async function getVault(actor: Actor) {
  requireTeamPerson(actor)
  const [vault] = await getDb().select(vaultFields).from(vaults).where(eq(vaults.userId, actor.userId))
  return vault ?? null
}

/** Before locking a key, because with a mistyped password it would not open at the next sign-in; and before losing it. */
async function requirePassword(actor: Actor, password: string) {
  const [credential] = await getDb().select({ hash: account.password }).from(account).where(and(eq(account.userId, actor.userId), eq(account.providerId, 'credential')))
  const { password: passwords } = await getAuth().$context
  if (!credential?.hash || !await passwords.verify({ hash: credential.hash, password })) fail(403, 'wrong_password')
}

/** What a browser says of the vault it has open: another tab may have started again, and a new vault counts from 1 too. */
type KnownVault = { id: string, version: number }
type VaultInput = { userId: string, password: string, byPassword: LockedKey, byRecovery: LockedKey, known?: KnownVault }

/** Without `known`, a new one. */
export async function saveVault(actor: Actor, { userId, password, byPassword, byRecovery, known }: VaultInput) {
  requireTeamPerson(actor)
  // A page from before someone else signed in: what it locked would never open for this person.
  if (userId !== actor.userId) fail(403, 'forbidden')
  await requirePassword(actor, password)
  const db = getDb()
  if (!known) {
    const [created] = await db.insert(vaults).values({ userId: actor.userId, byPassword, byRecovery }).onConflictDoNothing({ target: vaults.userId }).returning(vaultFields)
    return created ?? fail(409, 'vault_exists')
  }
  const [saved] = await db.update(vaults).set({ byPassword, byRecovery, version: known.version + 1, updatedAt: new Date() })
    .where(currentVault(actor, known)).returning(vaultFields)
  return saved ?? outdated(actor, known)
}

const currentVault = (actor: Actor, { id, version }: KnownVault) => and(eq(vaults.userId, actor.userId), eq(vaults.id, id), eq(vaults.version, version))
const outdated = async (actor: Actor, { id }: KnownVault) => fail(409, (await getVault(actor))?.id === id ? 'stale' : 'vault_changed')

/** Every note goes with it, for good: a browser left open is not enough, and only the vault that person was looking at. */
export async function restartVault(actor: Actor, { password, known }: { password: string, known: KnownVault }) {
  requireTeamPerson(actor)
  await requirePassword(actor, password)
  const [deleted] = await getDb().delete(vaults).where(currentVault(actor, known)).returning({ id: vaults.id })
  if (!deleted) await outdated(actor, known)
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
  const [saved] = await getDb().update(notes).set({ ciphertext, version: version + 1, updatedAt: new Date() }).where(and(ownNote(actor, id), eq(notes.version, version))).returning(noteFields)
  return saved ?? changedOrGone(actor, id)
}

/** For good, so only the text its person was looking at. */
export async function deleteNote(actor: Actor, id: string, { version }: { version: number }) {
  requireTeamPerson(actor)
  const [deleted] = await getDb().delete(notes).where(and(ownNote(actor, id), eq(notes.version, version))).returning({ id: notes.id })
  if (!deleted) await changedOrGone(actor, id)
  return { ok: true as const }
}

async function changedOrGone(actor: Actor, id: string) {
  const [exists] = await getDb().select({ id: notes.id }).from(notes).where(ownNote(actor, id))
  return exists ? fail(409, 'stale') : notFound()
}

/** As `nextCardToShow`: which one, because what it says only its person's browser knows. */
export async function nextNoteToShow(db: DbOrTx, actor: Actor, today: string, keptBefore: Date) {
  const [note] = await db.select({ id: notes.id, shownOn: notes.shownOn, since: notes.createdAt }).from(notes)
    .where(and(inArray(notes.vaultId, ownVault(actor)), lt(notes.createdAt, keptBefore)))
    .orderBy(...inTurn(notes, today), notes.id).limit(1)
  return note ?? null
}
export const markNoteShown = (tx: Tx, actor: Actor, id: string, today: string) => tx.update(notes).set({ shownOn: today }).where(ownNote(actor, id))
