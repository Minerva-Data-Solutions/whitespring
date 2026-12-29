// The private notes of «Coses ben fetes» in this browser (well-done 01, v0.49.0): opening them, reading and writing.
// The clear text and the key live only here, in the memory of the page (the key also in `key-store.ts`): they never
// travel, and never go through `useRead`. Shared by every component of the window; client only. Whoever signs out, or
// starts again, may do it in another tab or while something is on its way: every wait looks at `visit` when it ends.
import type { LockedKey, PrivateVault } from '#shared/utils/well-done'
import { createNotesKey, createRecoveryCode, decryptNote, encryptNote, keepable, lockKey, readRecoveryCode, unlockKey } from '~/utils/private-notes/crypto'
import { forgetKey, recallKey, rememberKey } from '~/utils/private-notes/key-store'

/**
 * `new`: nothing written yet · `locked`: this browser does not have the key · `insecure`: without HTTPS a browser
 * cannot encrypt, so nothing can be written.
 */
export type NotesState = 'loading' | 'failed' | 'insecure' | 'new' | 'locked' | 'open'
/** `text` is null for one this key cannot open. */
export type PrivateNote = { id: string, text: string | null, version: number, createdAt: string }
type SealedNote = { id: string, ciphertext: string, version: number, createdAt: string }

const state = ref<NotesState>('loading')
const notes = shallowRef<PrivateNote[]>([])
/** A new recovery code nobody has said they saved yet: `PrivateNotesGate` shows it until then. */
const unsavedCode = ref('')
/** What that code will lock once it is saved. Until then nothing changes: the code from before, if any, still works. */
let offered: { key: CryptoKey, password: string, vault: PrivateVault | null } | null = null
/** Goes up when a code is given up, also one still being made: that one is never shown nor kept. */
let givenUp = 0
let owner = ''
/** The key is always the one that opens this vault, or null. */
const vault = shallowRef<PrivateVault | null>(null)
let key: CryptoKey | null = null
/** What is being opened now, so that whoever asks meanwhile waits for the same. */
let opening: Promise<void> | null = null
let readAt = 0
/** Goes up with every change of the notes on screen or in another tab: what was asked for before it is already old. */
let changes = 0
/** Changes when someone leaves: an answer on its way then belongs to nobody. */
const visit = ref(0)

/** What was read is good for this long; what changes in another tab is told at once. */
const FRESH_MS = 5 * 60_000
/** The other tabs of this browser hold the same notes: `left` closes them there too, `changed` reads them again. */
const tabs = import.meta.client && 'BroadcastChannel' in window ? new BroadcastChannel('whitespring-private-notes') : null
const tell = (what: 'left' | 'changed') => tabs?.postMessage(what)

const readVault = () => $fetch<PrivateVault | null>('/api/v1/me/private-vault' as string).then(found => found || null)
const canEncrypt = () => !!globalThis.crypto?.subtle
const reveal = async ({ id, ciphertext, version, createdAt }: SealedNote, by: CryptoKey): Promise<PrivateNote> => ({ id, version, createdAt, text: await decryptNote(by, ciphertext, owner, id) })

function withdrawCode() {
  givenUp++
  offered = null
  unsavedCode.value = ''
}
/** Closes them in this tab: neither the key nor the clear text stay in memory. */
function close(to: NotesState) {
  visit.value++
  opening = vault.value = key = null
  notes.value = []
  withdrawCode()
  state.value = to
}
/** The key and the clear text leave this browser, every tab of it; what the server has stays. */
async function forget() {
  close('loading')
  await forgetKey()
  // Only now: a tab told before could still find the key and open them again.
  tell('left')
}
/** The session ended somewhere else: nothing readable stays on a screen left open. What was being written does. */
export function forgetIfSignedOut(error: unknown) {
  if (errorCode(error) !== 'unauthenticated') return
  const forgotten = forget(), here = visit.value
  void forgotten.then(() => { if (here === visit.value) state.value = 'failed' })
}

async function readWith(readable: CryptoKey, of: PrivateVault) {
  const here = visit.value, asked = changes, sealed = await $fetch<SealedNote[]>('/api/v1/me/private-notes' as string, { query: { vaultId: of.id } })
  const read = await Promise.all(sealed.map(note => reveal(note, readable)))
  if (here !== visit.value) return forgetKey(of.id)
  if (asked !== changes) return readWith(readable, of)
  vault.value = of
  key = readable
  changes++
  notes.value = read
  readAt = Date.now()
  state.value = 'open'
}
/** This browser opens them by itself from now on. */
async function use(unlocked: CryptoKey, of: PrivateVault) {
  const here = visit.value, kept = await keepable(unlocked)
  if (here !== visit.value) return
  await rememberKey({ userId: owner, vaultId: of.id, key: kept })
  // Someone left while it was being saved: it may have arrived after it was removed.
  if (here !== visit.value) return forgetKey(of.id)
  await readWith(kept, of)
}

/** Finds the vault and the key that opens it, if there is one at hand. */
async function open(findKey: (found: PrivateVault) => Promise<CryptoKey | null>, enter: typeof use): Promise<void> {
  if (!canEncrypt()) { state.value = 'insecure'; return }
  const here = visit.value, found = await readVault(), unlocked = found && await findKey(found)
  if (here !== visit.value) return
  if (unlocked) {
    try { return await enter(unlocked, found) }
    catch (error) {
      console.error('[private-notes] could not enter the vault', errorCode(error))
      if (errorCode(error) !== 'vault_changed') throw error
      // Started again somewhere else since it was found: the new one, if any, has another key.
      if (here !== visit.value) return
      return open(findKey, enter)
    }
  }
  key = null
  vault.value = found
  notes.value = []
  state.value = found ? 'locked' : 'new'
}
function keepOpening(work: Promise<void>) {
  const here = visit.value
  const running = work.catch((error: unknown) => {
    console.error('[private-notes] could not open', errorCode(error))
    if (here === visit.value) state.value = 'failed'
    forgetIfSignedOut(error)
  }).finally(() => { if (opening === running) opening = null })
  opening = running
  return running
}
/** Nothing changed since they were read: neither asked for nor decrypted again. */
const isCurrent = (found: PrivateVault) => state.value === 'open' && vault.value?.id === found.id && vault.value.changedAt === found.changedAt
/** With the key at hand or the one this browser remembers; whoever asks while it happens shares it. */
function read() {
  if (opening) return opening
  if (state.value === 'failed') state.value = 'loading'
  return keepOpening(open(async (found) => {
    if (key && vault.value?.id === found.id) return key
    const remembered = await recallKey()
    return remembered?.userId === owner && remembered.vaultId === found.id ? remembered.key : null
  }, async (unlocked, found) => {
    if (!isCurrent(found)) return readWith(unlocked, found)
    readAt = Date.now()
  }))
}

/** After the read on its way, if any: that one may have found what there was before. */
const readAgain = () => (opening ?? Promise.resolve()).then(read)

tabs?.addEventListener('message', ({ data }) => {
  if (data === 'left') {
    // This tab may have remembered it again a moment before.
    if (vault.value) void forgetKey(vault.value.id)
    close('failed')
    return
  }
  changes++
  if (state.value !== 'loading' || opening) void readAgain()
})

/** What this tab knew of the vault or of a note is old: it reads it all again, and whoever asked is told. */
const OUTDATED = ['vault_exists', 'vault_changed', 'stale', 'not_found']
async function orReadAgain<T>(work: Promise<T>) {
  try { return await work }
  catch (error) {
    console.error('[private-notes] the server refused', errorCode(error))
    if (OUTDATED.includes(errorCode(error))) { withdrawCode(); void readAgain() }
    throw error
  }
}
/** `userId`: whose the locks are; the server refuses them if the session is someone else's by now. */
const saveVault = (body: { userId: string, password: string, byPassword: LockedKey, byRecovery: LockedKey }, known: PrivateVault | null) =>
  orReadAgain($fetch<PrivateVault>('/api/v1/me/private-vault' as string, { method: 'PUT', body: { ...body, ...(known && { known: { id: known.id, version: known.version } }) } }))

export function usePrivateNotes() {
  const me = useMe()

  /** Reads them unless this tab already did a moment ago, and has the one that is `needed`. */
  async function load(needed?: string | null) {
    if (!me.value) return
    const isKnown = !needed || notes.value.some(({ id }) => id === needed)
    if (isKnown && state.value === 'open' && owner === me.value.id && Date.now() - readAt < FRESH_MS) return
    owner = me.value.id
    await read()
  }

  /** Someone just signed in: what another person left goes, and their password opens the notes with no more questions. */
  async function openAfterSignIn(userId: string, password: string) {
    const forgotten = forget()
    owner = userId
    await keepOpening(forgotten.then(() => open(found => unlockKey(found.byPassword, password, owner, 'password'), use)))
  }

  function offerCode(offer: NonNullable<typeof offered>) {
    offered = offer
    unsavedCode.value = createRecoveryCode()
  }
  /** The first note: a new key. It exists once its recovery code, only ever shown now, is saved. */
  async function create(password: string) {
    const asked = givenUp, created = await createNotesKey()
    if (asked === givenUp) offerCode({ key: created, password, vault: null })
  }
  /** Another recovery code; the one from before works until this one is saved. False when the password does not open them. */
  async function renewCode(password: string) {
    const asked = givenUp, current = vault.value!
    const unlocked = await unlockKey(current.byPassword, password, owner, 'password')
    if (unlocked && asked === givenUp) offerCode({ key: unlocked, password, vault: current })
    return !!unlocked
  }
  /** The person has the code: now it locks the key. `password`: when the one given before was not the right one. */
  async function saveCode(password?: string) {
    const { key: locking, vault: current, password: given } = offered!, here = visit.value, secret = password || given, by = owner, code = readRecoveryCode(unsavedCode.value)
    const saved = await saveVault({
      userId: by,
      password: secret,
      // Also with a new code: the notes may have been opened with a password from before.
      byPassword: await lockKey(locking, secret, by, 'password'),
      byRecovery: await lockKey(locking, code, by, 'recovery'),
    }, current)
    if (here !== visit.value) return
    withdrawCode()
    await orReadAgain(use(locking, saved))
    tell('changed')
  }

  /** False when it is not the password that locked them. */
  async function unlock(password: string) {
    const here = visit.value, current = vault.value!
    const unlocked = await unlockKey(current.byPassword, password, owner, 'password')
    if (unlocked && here === visit.value) await orReadAgain(use(unlocked, current))
    return !!unlocked
  }

  /**
   * After a new password: opens them with the recovery code (or the password from before) and locks the same key again
   * with the one of now. False when neither opens them; then nothing changed.
   */
  async function recover(codeOrOldPassword: string, password: string) {
    const here = visit.value, current = vault.value!, by = owner
    const unlocked = await unlockKey(current.byRecovery, readRecoveryCode(codeOrOldPassword), by, 'recovery') ?? await unlockKey(current.byPassword, codeOrOldPassword, by, 'password')
    if (!unlocked) return false
    const saved = await saveVault({ userId: by, password, byPassword: await lockKey(unlocked, password, by, 'password'), byRecovery: current.byRecovery }, current)
    if (here === visit.value) await orReadAgain(use(unlocked, saved))
    tell('changed')
    return true
  }

  /** Deletes the notes nobody can open any more, for good: those of the vault that was there when the person was asked. */
  async function startAgain(password: string, asked: PrivateVault) {
    await orReadAgain($fetch<unknown>('/api/v1/me/private-vault/restart' as string, { method: 'POST', body: { password, known: { id: asked.id, changedAt: asked.changedAt } } }))
    await forgetKey(asked.id)
    await read()
    tell('changed')
  }

  /** What was saved, shown if whoever wrote it is still here; with something newer on screen by now, all read again. */
  async function show(saved: Promise<SealedNote>, by: CryptoKey, place: (note: PrivateNote) => PrivateNote[]) {
    const here = visit.value, asked = changes, note = await reveal(await orReadAgain(saved), by)
    if (here !== visit.value) return
    const isLatest = asked === changes
    changes++
    tell('changed')
    if (isLatest) notes.value = place(note)
    else await readAgain()
  }
  async function write(text: string) {
    const id = crypto.randomUUID(), by = key!, vaultId = vault.value!.id
    const ciphertext = await encryptNote(by, text, owner, id)
    await show($fetch<SealedNote>('/api/v1/me/private-notes' as string, { method: 'POST', body: { id, vaultId, ciphertext } }), by, note => [note, ...notes.value])
  }
  async function rewrite({ id, version }: PrivateNote, text: string) {
    const by = key!, vaultId = vault.value!.id, ciphertext = await encryptNote(by, text, owner, id)
    await show($fetch<SealedNote>(`/api/v1/me/private-notes/${id}` as string, { method: 'PUT', body: { vaultId, version, ciphertext } }), by, note => notes.value.map(other => (other.id === id ? note : other)))
  }
  async function remove({ id, version }: PrivateNote) {
    await orReadAgain($fetch<unknown>(`/api/v1/me/private-notes/${id}` as string, { method: 'DELETE', query: { vaultId: vault.value!.id, version } }))
    changes++
    notes.value = notes.value.filter(other => other.id !== id)
    tell('changed')
  }

  return { state: readonly(state), visit: readonly(visit), vault, notes, unsavedCode: readonly(unsavedCode), load, openAfterSignIn, create, saveCode, withdrawCode, unlock, recover, renewCode, startAgain, write, rewrite, remove, forget }
}
