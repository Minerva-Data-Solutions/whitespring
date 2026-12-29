// Where a browser remembers the key of the private notes until sign-out (well-done 01, v0.49.0): IndexedDB, the only
// storage that keeps a `CryptoKey` nobody can export. One at a time: who signs in next finds nothing.
export type RememberedKey = { userId: string, vaultId: string, key: CryptoKey }

const DATABASE = 'whitespring-private-notes'
const STORE = 'keys'
const SLOT = 'current'

const settled = <T>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => {
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})
/** Answers once it is really on the disk: a request may succeed and its transaction still fail. */
async function inStore<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => { readonly result: T }) {
  const opening = indexedDB.open(DATABASE, 1)
  opening.onupgradeneeded = () => opening.result.createObjectStore(STORE)
  const database = await settled(opening)
  try {
    const transaction = database.transaction(STORE, mode), request = work(transaction.objectStore(STORE))
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve()
      transaction.onabort = () => reject(transaction.error)
    })
    return request.result
  }
  finally { database.close() }
}

// A browser may refuse the storage (some private windows): then the key lasts as long as the page.
export const rememberKey = (remembered: RememberedKey) => inStore('readwrite', store => store.put(remembered, SLOT)).catch(() => undefined)
export const recallKey = () => inStore<RememberedKey | undefined>('readonly', store => store.get(SLOT)).catch(() => undefined)

/** `vaultId`: only the key of that vault, when somebody else's may be there by now. */
export async function forgetKey(vaultId?: string) {
  try {
    await inStore<unknown>('readwrite', (store) => {
      if (!vaultId) return store.clear()
      const found: IDBRequest<RememberedKey | undefined> = store.get(SLOT)
      found.onsuccess = () => { if (found.result?.vaultId === vaultId) store.delete(SLOT) }
      return found
    })
  }
  catch {
    // Never in the way of signing out: a browser that refuses the storage kept nothing.
    try { await settled(indexedDB.deleteDatabase(DATABASE)) }
    catch { console.error('[private-notes] the key could not be removed from this browser') }
  }
}
