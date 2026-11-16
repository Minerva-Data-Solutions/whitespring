// A control that shows server data and asks the API to change it on the spot (a permission, a preference). While the
// request is on its way the control shows what was asked, marked as busy, and takes no other change; afterwards it
// shows what the server says — the new value, or the old one when the change was refused. `saved` names the last
// control whose change went through, for a moment, so the page can say «saved» next to it.
export function useAsked() {
  const asked = reactive(new Map<string, string | boolean>())
  const saved = ref<string | null>(null)
  let timer: ReturnType<typeof setTimeout> | undefined
  onBeforeUnmount(() => clearTimeout(timer))

  /** `send` makes the change and resolves to whether the server accepted it (it reports its own failure). */
  async function ask<T extends string | boolean>(ev: Event, key: string, send: (value: T) => Promise<boolean>) {
    const el = ev.target as HTMLInputElement | HTMLSelectElement
    const read = () => (el instanceof HTMLInputElement && el.type === 'checkbox' ? el.checked : el.value) as T
    const write = (v: string | boolean) => { if (typeof v === 'boolean') (el as HTMLInputElement).checked = v; else el.value = v }
    if (asked.has(key)) { write(asked.get(key)!); return } // one change at a time
    const want = read()
    asked.set(key, want)
    saved.value = null
    let ok = false
    try { ok = await send(want) }
    finally { asked.delete(key) }
    if (!ok) return
    saved.value = key
    clearTimeout(timer)
    timer = setTimeout(() => { if (saved.value === key) saved.value = null }, 2500)
  }
  /** What the control shows: what was asked while it is on its way, otherwise the server's value. */
  const shown = <T extends string | boolean>(key: string, current: T) => (asked.has(key) ? asked.get(key) as T : current)
  const busy = (key: string) => asked.has(key)
  /** Any control whose key starts with `prefix` (a row's id) is on its way. */
  const busyUnder = (prefix: string) => [...asked.keys()].some(k => k.startsWith(prefix))
  return { ask, shown, busy, busyUnder, saved, anyBusy: computed(() => asked.size > 0) }
}
