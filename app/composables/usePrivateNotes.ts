// The private notes of «Coses ben fetes» in this browser (well-done 01, v0.49.0): opening them, reading and writing.
// The clear text and the key live only here, in the memory of the page (the key also in `key-store.ts`): they never
// travel, and never go through `useRead`. Shared by every component of the window; client only.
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
let owner = ''
let vault: PrivateVault | null = null
let key: CryptoKey | null = null
/** What is being opened now, so that whoever asks meanwhile waits for the same. */
let opening: Promise<void> | null = null
/** Changes when someone leaves: an answer on its way then belongs to nobody. */
let visit = 0

const readVault = () => $fetch<PrivateVault | null>('/api/v1/me/private-vault' as string).then(found => found || null)
const saveVault = (body: { password: string, byPassword: LockedKey, byRecovery: LockedKey, version?: number }) => $fetch<PrivateVault>('/api/v1/me/private-vault' as string, { method: 'PUT', body })
const canEncrypt = () => !!globalThis.crypto?.subtle
const reveal = async ({ id, ciphertext, version, createdAt }: SealedNote, by: CryptoKey): Promise<PrivateNote> => ({ id, version, createdAt, text: await decryptNote(by, ciphertext, owner, id) })

/** The key and the clear text leave this browser; what the server has stays. */
async function forget() {
  visit++
  opening = vault = key = null
  notes.value = []
  unsavedCode.value = ''
  state.value = 'loading'
  await forgetKey()
}

async function readWith(readable: CryptoKey) {
  const here = visit, sealed = await $fetch<SealedNote[]>('/api/v1/me/private-notes' as string)
  const read = await Promise.all(sealed.map(note => reveal(note, readable)))
  if (here !== visit) return
  key = readable
  notes.value = read
  state.value = 'open'
}
/** This browser opens them by itself from now on. */
async function use(unlocked: CryptoKey) {
  const here = visit, kept = await keepable(unlocked)
  if (here !== visit) return
  await rememberKey({ userId: owner, vaultId: vault!.id, key: kept })
  await readWith(kept)
}

/** Finds the vault and the key that opens it, if there is one at hand. */
async function open(findKey: (found: PrivateVault) => Promise<CryptoKey | null>, enter: (found: CryptoKey) => Promise<void>) {
  if (!canEncrypt()) { state.value = 'insecure'; return }
  const here = visit, found = await readVault(), unlocked = found && await findKey(found)
  if (here !== visit) return
  vault = found
  if (unlocked) await enter(unlocked)
  else state.value = found ? 'locked' : 'new'
}
function keepOpening(work: Promise<void>) {
  const here = visit
  const running = work.catch((error: unknown) => {
    console.error('[private-notes] could not open', errorCode(error))
    if (here === visit) state.value = 'failed'
  }).finally(() => { if (opening === running) opening = null })
  opening = running
  return running
}

export function usePrivateNotes() {
  const me = useMe()

  /** Reads them with the key this browser remembers; whoever asks while it happens shares it. */
  function load() {
    if (opening) return opening
    owner = me.value!.id
    const recall = async (found: PrivateVault) => {
      const remembered = await recallKey()
      return remembered?.userId === owner && remembered.vaultId === found.id ? remembered.key : null
    }
    return keepOpening(open(recall, readWith))
  }

  /** Someone just signed in: what another person left goes, and their password opens the notes with no more questions. */
  async function openAfterSignIn(userId: string, password: string) {
    const forgotten = forget()
    owner = userId
    await keepOpening(forgotten.then(() => open(found => unlockKey(found.byPassword, password, owner, 'password'), use)))
  }

  /** The first note: a new key, locked with the password and with a recovery code that is only ever shown now. */
  async function create(password: string) {
    const created = await createNotesKey(), code = createRecoveryCode()
    vault = await saveVault({
      password,
      byPassword: await lockKey(created, password, owner, 'password'),
      byRecovery: await lockKey(created, readRecoveryCode(code), owner, 'recovery'),
    })
    unsavedCode.value = code
    await use(created)
  }

  /** False when it is not the password that locked them. */
  async function unlock(password: string) {
    const unlocked = await unlockKey(vault!.byPassword, password, owner, 'password')
    if (unlocked) await use(unlocked)
    return !!unlocked
  }

  /**
   * After a new password: opens them with the recovery code (or the password from before) and locks the same key again
   * with the one of now. False when neither opens them; then nothing changed.
   */
  async function recover(codeOrOldPassword: string, password: string) {
    const old = vault!
    const unlocked = await unlockKey(old.byRecovery, readRecoveryCode(codeOrOldPassword), owner, 'recovery') ?? await unlockKey(old.byPassword, codeOrOldPassword, owner, 'password')
    if (!unlocked) return false
    vault = await saveVault({ password, byPassword: await lockKey(unlocked, password, owner, 'password'), byRecovery: old.byRecovery, version: old.version })
    await use(unlocked)
    return true
  }

  /** Another recovery code; the one from before stops working. False when the password does not open them. */
  async function renewCode(password: string) {
    const old = await readVault()
    const unlocked = old && await unlockKey(old.byPassword, password, owner, 'password')
    if (!unlocked) return false
    const code = createRecoveryCode()
    vault = await saveVault({ password, byPassword: old.byPassword, byRecovery: await lockKey(unlocked, readRecoveryCode(code), owner, 'recovery'), version: old.version })
    unsavedCode.value = code
    return true
  }

  /** Deletes the notes nobody can open any more, for good. */
  async function startAgain() {
    await $fetch<unknown>('/api/v1/me/private-vault' as string, { method: 'DELETE' })
    await forget()
    await load()
  }

  async function write(text: string) {
    const id = crypto.randomUUID()
    const saved = await $fetch<SealedNote>('/api/v1/me/private-notes' as string, { method: 'POST', body: { id, vaultId: vault!.id, ciphertext: await encryptNote(key!, text, owner, id) } })
    notes.value = [await reveal(saved, key!), ...notes.value]
  }
  async function rewrite(note: PrivateNote, text: string) {
    const saved = await $fetch<SealedNote>(`/api/v1/me/private-notes/${note.id}` as string, { method: 'PUT', body: { version: note.version, ciphertext: await encryptNote(key!, text, owner, note.id) } })
    const read = await reveal(saved, key!)
    notes.value = notes.value.map(other => (other.id === note.id ? read : other))
  }
  async function remove(note: PrivateNote) {
    await $fetch<unknown>(`/api/v1/me/private-notes/${note.id}` as string, { method: 'DELETE' })
    notes.value = notes.value.filter(other => other.id !== note.id)
  }

  return { state: readonly(state), notes, unsavedCode, load, openAfterSignIn, create, unlock, recover, renewCode, startAgain, write, rewrite, remove, forget }
}
