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

const vaultFields = { id: vaults.id, byPassword: vaults.byPassword, byRecovery: vaults.byRecovery, version: vaults.version, changedAt: vaults.updatedAt }
const noteFields = { id: notes.id, ciphertext: notes.ciphertext, version: notes.version, createdAt: notes.createdAt }

const ownVault = (actor: Actor) => getDb().select({ id: vaults.id }).from(vaults).where(eq(vaults.userId, actor.userId))
const ownNote = (actor: Actor, id: string) => and(eq(notes.id, id), inArray(notes.vaultId, ownVault(actor)))

export async function getVault(actor: Actor) {
  requireTeamPerson(actor)
  const [vault] = await getDb().select(vaultFields).from(vaults).where(eq(vaults.userId, actor.userId))
  return vault ?? null
}

/** Before locking a key, because with a mistyped password it would not open at the next sign-in; and before losing it. */
async function withPassword<T>(actor: Actor, password: string, work: (tx: Tx) => Promise<T>) {
  const ownCredential = and(eq(account.userId, actor.userId), eq(account.providerId, 'credential'))
  const [credential] = await getDb().select({ hash: account.password }).from(account).where(ownCredential)
  const { password: passwords } = await getAuth().$context
  if (!credential?.hash || !await passwords.verify({ hash: credential.hash, password })) fail(403, 'wrong_password')
  return getDb().transaction(async (tx) => {
    // Checking it takes a while, and it may have been changed meanwhile: now it stays the same until the end.
    const [same] = await tx.select({ id: account.id }).from(account).where(and(ownCredential, eq(account.password, credential.hash!))).for('share')
    if (!same) fail(403, 'wrong_password')
    return work(tx)
  })
}

/** What a browser says of the vault it has open: another tab may have started again, and a new vault counts from 1 too. */
type KnownVault = { id: string, version: number }
type VaultInput = { userId: string, password: string, byPassword: LockedKey, byRecovery: LockedKey, known?: KnownVault }

/** Without `known`, a new one. */
export async function saveVault(actor: Actor, { userId, password, byPassword, byRecovery, known }: VaultInput) {
  requireTeamPerson(actor)
  // A page from before someone else signed in: what it locked would never open for this person.
  if (userId !== actor.userId) fail(403, 'forbidden')
  return withPassword(actor, password, async (tx) => {
    if (!known) {
      const [created] = await tx.insert(vaults).values({ userId: actor.userId, byPassword, byRecovery }).onConflictDoNothing({ target: vaults.userId }).returning(vaultFields)
      return created ?? fail(409, 'vault_exists')
    }
    const { version } = await lockVault(tx, actor, known.id)
    if (version !== known.version) fail(409, 'stale')
    const [saved] = await tx.update(vaults).set({ byPassword, byRecovery, version: version + 1, updatedAt: new Date() }).where(eq(vaults.id, known.id)).returning(vaultFields)
    return saved!
  })
}

/** Until the end, nobody else changes it nor its notes. */
async function lockVault(tx: Tx, actor: Actor, id: string) {
  const [vault] = await tx.select(vaultFields).from(vaults).where(and(eq(vaults.userId, actor.userId), eq(vaults.id, id))).for('update')
  return vault ?? fail(409, 'vault_changed')
}

/**
 * Every note goes with it, for good: a browser left open is not enough, and only what that person was looking at. A
 * note written or changed since then, in any browser, stops it (`changedAt`).
 */
export async function restartVault(actor: Actor, { password, known }: { password: string, known: { id: string, changedAt: Date | string } }) {
  requireTeamPerson(actor)
  await withPassword(actor, password, async (tx) => {
    const { changedAt } = await lockVault(tx, actor, known.id)
    if (changedAt.getTime() !== new Date(known.changedAt).getTime()) fail(409, 'stale')
    await tx.delete(vaults).where(eq(vaults.id, known.id))
  })
  return { ok: true as const }
}

/** Those of the vault whose key the browser has: with another one's key they would look unreadable. */
export async function listNotes(actor: Actor, vaultId: string) {
  requireTeamPerson(actor)
  const found = await getDb().select(noteFields).from(notes).where(and(eq(notes.vaultId, vaultId), inArray(notes.vaultId, ownVault(actor)))).orderBy(desc(notes.createdAt), desc(notes.id))
  // None may mean that it is gone: looked at afterwards, one that is still there was there all along.
  if (!found.length && !(await ownVault(actor)).some(({ id }) => id === vaultId)) fail(409, 'vault_changed')
  return found
}

/**
 * Before any change of a note, so that nobody starts again without having seen it. With another vault than the one the
 * browser has the key of, nothing changes: a text it encrypted would never open.
 */
async function touchVault(tx: Tx, actor: Actor, id: string) {
  const [vault] = await tx.update(vaults).set({ updatedAt: new Date() }).where(and(eq(vaults.userId, actor.userId), eq(vaults.id, id))).returning({ id: vaults.id })
  if (!vault) fail(409, 'vault_changed')
}

export async function createNote(actor: Actor, { id, vaultId, ciphertext }: { id: string, vaultId: string, ciphertext: string }) {
  requireTeamPerson(actor)
  return getDb().transaction(async (tx) => {
    await touchVault(tx, actor, vaultId)
    await tx.insert(notes).values({ id, vaultId, ciphertext }).onConflictDoNothing({ target: notes.id })
    const [note] = await tx.select(noteFields).from(notes).where(and(eq(notes.id, id), eq(notes.vaultId, vaultId)))
    return note ?? notFound()
  })
}

export async function updateNote(actor: Actor, id: string, { vaultId, ciphertext, version }: { vaultId: string, ciphertext: string, version: number }) {
  requireTeamPerson(actor)
  return getDb().transaction(async (tx) => {
    await touchVault(tx, actor, vaultId)
    const [saved] = await tx.update(notes).set({ ciphertext, version: version + 1, updatedAt: new Date() }).where(and(eq(notes.id, id), eq(notes.vaultId, vaultId), eq(notes.version, version))).returning(noteFields)
    return saved ?? changedOrGone(tx, vaultId, id)
  })
}

/** For good, so only the text its person was looking at. */
export async function deleteNote(actor: Actor, id: string, { vaultId, version }: { vaultId: string, version: number }) {
  requireTeamPerson(actor)
  await getDb().transaction(async (tx) => {
    await touchVault(tx, actor, vaultId)
    const [deleted] = await tx.delete(notes).where(and(eq(notes.id, id), eq(notes.vaultId, vaultId), eq(notes.version, version))).returning({ id: notes.id })
    if (!deleted) await changedOrGone(tx, vaultId, id)
  })
  return { ok: true as const }
}

async function changedOrGone(tx: Tx, vaultId: string, id: string) {
  const [exists] = await tx.select({ id: notes.id }).from(notes).where(and(eq(notes.id, id), eq(notes.vaultId, vaultId)))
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
