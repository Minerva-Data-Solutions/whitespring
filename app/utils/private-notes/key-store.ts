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
async function inStore<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>) {
  const opening = indexedDB.open(DATABASE, 1)
  opening.onupgradeneeded = () => opening.result.createObjectStore(STORE)
  const database = await settled(opening)
  try { return await settled(work(database.transaction(STORE, mode).objectStore(STORE))) }
  finally { database.close() }
}

// A browser may refuse the storage (some private windows): then the key lasts as long as the page.
export const rememberKey = (remembered: RememberedKey) => inStore('readwrite', store => store.put(remembered, SLOT)).catch(() => undefined)
export const recallKey = () => inStore<RememberedKey | undefined>('readonly', store => store.get(SLOT)).catch(() => undefined)
export const forgetKey = () => inStore('readwrite', store => store.clear()).catch(() => console.error('[private-notes] the key could not be removed from this browser'))
