// What the API last answered, kept in this window's memory only (v0.46.0): going back to a page shows it at once and
// the server is asked again behind it. Nothing is written to the device, and signing out empties it.
//
// Two rules keep it honest: a read made before this person's last change is never shown again (they would see their own
// work undone for a moment), and what is shown is always read again unless it is only a moment old.

/** What a page asked for: enough to ask again, or to ask the same about another record. */
export interface ReadSpec { url: string, query: Record<string, unknown> }
/** The page the read belongs to; `params` tell which parts of its reads name the record on screen. */
export interface ReadPage { name: string, path: string, params: string[] }
type Load = (spec: ReadSpec, signal?: AbortSignal) => Promise<unknown>
interface Entry { value: unknown, at: number }
interface Known { spec: ReadSpec, load: Load }

const copy = <T>(value: T): T => structuredClone(value)
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

export function createReadMemory({ now = () => performance.now(), limit = 200, freshMs = 3000 } = {}) {
  const entries = new Map<string, Entry>()
  const running = new Map<string, { at: number, promise: Promise<unknown> }>()
  const pages = new Map<string, { page: ReadPage, reads: Map<string, Known> }>()
  let wroteAt = -Infinity

  const idOf = (spec: ReadSpec) => `${spec.url}?${JSON.stringify(spec.query)}`
  /** Read since this person's last change. */
  const current = (e: { at: number } | undefined): e is Entry => !!e && e.at > wroteAt
  const fresh = (e: Entry | undefined) => current(e) && now() - e.at < freshMs

  function keep(id: string, entry: Entry) {
    entries.delete(id)
    entries.set(id, entry)
    if (entries.size > limit) entries.delete(entries.keys().next().value!)
  }

  /** Ask the server without anyone waiting for it; two callers share one request. */
  function renew(id: string, { spec, load }: Known): Promise<unknown> {
    const going = running.get(id)
    if (going && going.at > wroteAt) return going.promise
    const at = now()
    const promise = load(spec).then((value) => {
      keep(id, { value: copy(value), at })
      return value
    }).finally(() => { if (running.get(id)?.promise === promise) running.delete(id) })
    running.set(id, { at, promise })
    return promise
  }

  function note(id: string, known: Known, page: ReadPage) {
    const seen = pages.get(page.path) ?? { page, reads: new Map<string, Known>() }
    seen.reads.set(id, known)
    pages.delete(page.path)
    pages.set(page.path, seen)
    if (pages.size > limit) pages.delete(pages.keys().next().value!)
  }

  return {
    /**
     * The answer to show. `opening` = the page has nothing yet: what is remembered comes back at once and `onNewer`
     * says when the server answered something else. Any other read (a refresh) always waits for the server.
     */
    async read(spec: ReadSpec, load: Load, opts: { page: ReadPage, opening: boolean, signal?: AbortSignal, onNewer: () => void }): Promise<unknown> {
      const id = idOf(spec)
      const known = { spec, load }
      note(id, known, opts.page)
      if (opts.opening) {
        const hit = entries.get(id)
        if (current(hit)) {
          if (!fresh(hit)) {
            renew(id, known).then((value) => {
              // Changed by this person meanwhile: their own refresh brings the right answer.
              if (current(entries.get(id)) && !same(value, hit.value)) opts.onNewer()
            }, () => {
              // Gone, or no longer allowed: ask again in the open, so the page says so.
              entries.delete(id)
              opts.onNewer()
            })
          }
          return copy(hit.value)
        }
        const going = running.get(id)
        if (going && going.at > wroteAt) return copy(await going.promise)
      }
      const at = now()
      const value = await load(spec, opts.signal)
      keep(id, { value: copy(value), at })
      return value
    },
    /** The answer that has just arrived, for the page that was told about it. */
    latest: (spec: ReadSpec) => {
      const hit = entries.get(idOf(spec))
      return current(hit) ? { value: copy(hit.value) } : null
    },
    /** What the server rendered into the page is a read like any other. */
    seed(spec: ReadSpec, load: Load, value: unknown, page: ReadPage) {
      const id = idOf(spec)
      note(id, { spec, load }, page)
      keep(id, { value: copy(value), at: now() })
    },
    /**
     * Someone is about to open this page: ask now what it asked last time. A record never opened asks what another of
     * its kind did (`/projects/A` tells what `/projects/B` needs), its id in place of the other's.
     */
    warm(page: ReadPage) {
      const seen = pages.get(page.path) ?? [...pages.values()].reverse().find(p => page.params.length && p.page.name === page.name && p.page.params.length === page.params.length)
      if (!seen) return
      for (const known of seen.reads.values()) {
        const spec = seen.page.params.reduce((s, from, i) => JSON.parse(JSON.stringify(s).replaceAll(from, page.params[i]!)) as ReadSpec, known.spec)
        const id = idOf(spec)
        if (!fresh(entries.get(id))) renew(id, { spec, load: known.load }).catch(() => entries.delete(id))
      }
    },
    /** This person changed something: nothing read before is shown again. */
    wrote() { wroteAt = now() },
    clear() {
      entries.clear()
      running.clear()
      pages.clear()
      wroteAt = now()
    },
  }
}
