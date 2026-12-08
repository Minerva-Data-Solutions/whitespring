// Letters on the current task(s) (keyboard-first OR-3, decisions 03 and 06). Given what is current — the open sheet's
// task, a list's active row, or a selection — S A I D P E T L and Enter act on it: a picker where it needs one
// (`TaskActionPicker`), then the API, then a toast with «Desfés» that ⌘Z (Ctrl+Z) also triggers while it is on screen.
//
//   const keys = useTaskKeys({
//     scope: 'list',                                     // or 'sheet' (the sheet's <dialog data-shortcut-scope="sheet">)
//     current: () => selection.value.length ? selection.value : active.value ? [active.value] : [],
//     onUpdated: (tasks, change) => merge(tasks),        // new values and `version` of each task that changed (also
//                                                        //   after an undo: `change.label` is '' then)
//     reload: () => refresh(),                           // after a clash, a bulk change that missed some, or after
//                                                        //   every change when there is no `onUpdated`
//     open: task => openSheet(task.id),                  // Enter (leave it out where Enter means nothing)
//   })
//   keys.run('status')                                   // the same from a button or the palette (optionally on other tasks:
//   keys.run('status', [task])                           //   a search result)
//   keys.actions.value                                   // what applies now: { action, key, label, aria, run } (⌘K, buttons)
//
// - A task is `{ id, version, title?, status?, assigneeId?, priority?, dueDate?, estimateMinutes? }`. The values it
//   carries are what undo puts back: a field that is not given can be changed but not undone.
// - One task: PATCH /tasks/{id} with its `version`. Several (S A I D P): PATCH /tasks with `{ items: [{ id, version }],
//   set }` and an Idempotency-Key; each task answers on its own (`{ id, ok, version?, code? }`), the toast says how many
//   applied and which ones someone else had changed. E, T, L and Enter take one task only.
// - A 409 `stale` re-reads the task (handed to `onUpdated`) and says so; nothing is retried by itself. Undo calls the
//   same routes with the previous values and the new versions: a task changed since is left as it is, and that is said.
// - No confirmation, not even to cancel a task: the toast is the safety net. T starts or stops this task's timer, L opens
//   the usual «plan a block» dialog. The letters are registered in the shortcut registry (`useShortcuts`) under the
//   given scope while there is a current task; `keys: false` only offers `run` and `actions` (the palette).
import type { PickerMode } from '~/composables/useActionPicker'

export interface TaskRef {
  id: string
  version: number
  title?: string
  status?: string
  assigneeId?: string | null
  priority?: string
  dueDate?: string | null
  estimateMinutes?: number | null
}
/** A task row (a list's, a card, the sheet's) as the letters see it: only the fields they change and undo puts back. */
export const toTaskRef = (x: TaskRef): TaskRef => ({
  id: x.id, version: x.version, title: x.title, status: x.status, assigneeId: x.assigneeId, priority: x.priority, dueDate: x.dueDate, estimateMinutes: x.estimateMinutes,
})
export type TaskAction = 'status' | 'assignee' | 'assignMe' | 'due' | 'priority' | 'estimate' | 'timer' | 'plan' | 'open'
type Field = 'status' | 'assigneeId' | 'dueDate' | 'priority' | 'estimateMinutes'
/** What changed: the field, the value sent and what it reads as («En revisió»); an undo hands over `label: ''`. */
export interface TaskChange { field: Field, value: string | number | null, label: string }
export interface TaskKeysOptions {
  current: MaybeRefOrGetter<readonly TaskRef[]>
  scope?: 'list' | 'sheet'
  /** Register the letters (default true). */
  keys?: boolean
  onUpdated?: (tasks: TaskRef[], change: TaskChange) => void
  reload?: () => unknown
  open?: (task: TaskRef) => void
}

interface ActionDef { action: TaskAction, key: string, single?: boolean, field?: Field, mode?: PickerMode }
const ACTIONS: ActionDef[] = [
  { action: 'status', key: 's', field: 'status', mode: 'status' },
  { action: 'assignee', key: 'a', field: 'assigneeId', mode: 'assignee' },
  { action: 'assignMe', key: 'i', field: 'assigneeId' },
  { action: 'due', key: 'd', field: 'dueDate', mode: 'due' },
  { action: 'priority', key: 'p', field: 'priority', mode: 'priority' },
  { action: 'estimate', key: 'e', field: 'estimateMinutes', mode: 'estimate', single: true },
  { action: 'timer', key: 't', single: true },
  { action: 'plan', key: 'l', single: true },
  { action: 'open', key: 'enter', single: true },
]
/** The letter of each action (for tooltips and `aria-keyshortcuts` on buttons that do the same). */
/** The route takes at most this many tasks per call: a bigger selection goes in several calls. */
const BULK_LIMIT = 100

/**
 * Our own writes, as «task id @ version it had → version our write gave it». An undo sends the version its change left,
 * moved forward along this chain: two changes to one task, undone newest first, then do not clash with each other,
 * while a change by someone else (a version not in the chain) still answers `stale`. Browser memory only, ids and numbers.
 */
const ourWrites = new Map<string, number>()
function wrote(id: string, from: number, to: number | undefined) {
  if (to !== undefined && to !== from) ourWrites.set(`${id}@${from}`, to)
}
function latestOurs(id: string, version: number) {
  let v = version
  for (let next = ourWrites.get(`${id}@${v}`); next !== undefined; next = ourWrites.get(`${id}@${v}`)) v = next
  return v
}

export const TASK_ACTION_KEYS = Object.fromEntries(ACTIONS.map(a => [a.action, a.key])) as Record<TaskAction, string>

interface TaskRow { id: string, version: number, title: string, status: string, assigneeId: string | null, priority: string, dueDate: string | null, estimateMinutes: number | null }
interface BulkResult { id: string, ok: boolean, version?: number, code?: string }
interface UndoOutcome { done: number, total: number, stale: number }

const fresh = (task: TaskRef, r: TaskRow): TaskRef => ({
  ...task, version: r.version, title: r.title, status: r.status, assigneeId: r.assigneeId, priority: r.priority, dueDate: r.dueDate, estimateMinutes: r.estimateMinutes,
})

/**
 * The letters' «Desfés» toast (one per page, whichever list or sheet made the change). `owns`: ⌘Z is its now (the toast
 * is on screen and there is something to undo). A page with an undo of its own (Today's replanning) leaves ⌘Z to it
 * while it `owns` it, and `dismiss`es it when something of its own happens later: one ⌘Z undoes the last change, never
 * two.
 */
export function useTaskUndo() {
  const toasts = useToasts()
  const stack = useUndoStack('task-keys')
  const id = useState<number | null>('task-keys-undo-toast', () => null)
  const visible = computed(() => id.value !== null && toasts.toasts.value.some(x => x.id === id.value))
  const owns = computed(() => visible.value && (stack.stack.value.length > 0 || stack.running.value))
  function dismiss() {
    if (id.value !== null) toasts.dismiss(id.value)
    id.value = null
  }
  return { id, visible, owns, dismiss }
}

export function useTaskKeys(opts: TaskKeysOptions) {
  const { t } = useI18n()
  const me = useMe()
  const timer = useTimer()
  const toasts = useToasts()
  const picker = useActionPicker()
  const { plan } = usePlanTask()
  const { register } = useShortcuts()
  const { aria } = useShortcutLabel()
  // One stack and one «Desfés» toast for every place on the page that changes tasks (a list and the sheet over it).
  const undo = useUndoStack('task-keys')
  const { id: undoToast, visible: undoVisible, owns: ownsUndo } = useTaskUndo()
  // ⌘Z only undoes what a toast still offers: once it has gone (6 s, or the page changed) the stack is emptied.
  watch(undoVisible, (v) => { if (!v && !undo.running.value) undo.clear() })
  const route = useRoute()
  watch(() => route.path, () => { undo.clear(); if (undoToast.value !== null) toasts.dismiss(undoToast.value) })
  const busy = ref(false)
  let focusBack: HTMLElement | null = null

  const targets = () => toValue(opts.current)
  const applies = (a: ActionDef, list = targets()) => list.length > 0 && (!a.single || list.length === 1) && (a.action !== 'open' || !!opts.open) && (a.action !== 'assignMe' || !!me.value)
  const actionLabel = (a: TaskAction, n: number) => t(`taskKeys.actions.${a}`, n)
  const fieldLabel = (f: Field) => t(`taskKeys.fields.${f}`)

  async function run(action: TaskAction, on?: readonly TaskRef[]) {
    const list = on ?? targets()
    const def = ACTIONS.find(a => a.action === action)!
    if (busy.value || !applies(def, list)) return
    const task = list[0]!
    if (action === 'open') return opts.open?.(task)
    if (action === 'timer') return timer.state.value?.current?.taskId === task.id ? timer.stop() : timer.start(task.id)
    if (action === 'plan') return plan({ taskId: task.id, title: task.title, userId: task.assigneeId ?? undefined })
    if (action === 'assignMe') return change(list, 'assigneeId', me.value!.id, me.value!.name)
    const field = def.field!
    const values = new Set(list.map(x => x[field]))
    const current = values.size === 1 && !values.has(undefined) ? [...values][0] as string | number | null : undefined
    const picked = await picker.open({ mode: def.mode!, current, subject: list.length === 1 ? task.title : t('taskKeys.tasks', { n: list.length }, list.length) })
    if (picked) await change(list, field, picked.value, picked.label)
  }

  async function change(list: readonly TaskRef[], field: Field, value: string | number | null, label: string) {
    const todo = list.filter(x => x[field] === undefined || x[field] !== value)
    if (!todo.length || busy.value) return
    busy.value = true
    focusBack = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null
    const what: TaskChange = { field, value, label }
    try {
      if (todo.length === 1) await changeOne(todo[0]!, what)
      else await changeMany(todo, what)
    }
    finally { busy.value = false }
  }

  const patchOne = (id: string, body: Record<string, unknown>) => $fetch<TaskRow>(`/api/v1/tasks/${id}` as string, { method: 'PATCH', body })
  /** The bulk route, in calls of at most `BULK_LIMIT` tasks; the answers are joined in order. */
  async function patchMany(items: { id: string, version: number }[], set: Record<string, unknown>) {
    const results: BulkResult[] = []
    for (let i = 0; i < items.length; i += BULK_LIMIT) {
      const part = await $fetch<{ results: BulkResult[] }>('/api/v1/tasks' as string, { method: 'PATCH', body: { items: items.slice(i, i + BULK_LIMIT), set }, headers: { 'Idempotency-Key': newKey() } })
      for (const r of part.results) {
        const from = items.find(x => x.id === r.id)?.version
        if (r.ok && from !== undefined) wrote(r.id, from, r.version)
      }
      results.push(...part.results)
    }
    return { results }
  }

  /** Someone changed it meanwhile: read it again, hand it over, say so. */
  async function reread(task: TaskRef, change: TaskChange) {
    try {
      const r = await $fetch<TaskRow>(`/api/v1/tasks/${task.id}` as string)
      opts.onUpdated?.([fresh(task, r)], change)
    }
    catch { /* gone or hidden: the list reload says it */ }
    await opts.reload?.()
  }
  /** Hand the new values over; a caller that only reloads gets a reload (its rows need the new versions). */
  async function updated(tasks: TaskRef[], change: TaskChange) {
    if (opts.onUpdated) opts.onUpdated(tasks, change)
    else await opts.reload?.()
  }

  async function changeOne(task: TaskRef, what: TaskChange) {
    const { field, value } = what
    let r: TaskRow
    try { r = await patchOne(task.id, { version: task.version, [field]: value }) }
    catch (e) {
      if (errorCode(e) === 'stale') { toasts.warning(t('taskKeys.stale')); await reread(task, what) }
      else toasts.error(e)
      return
    }
    wrote(task.id, task.version, r.version)
    const next = fresh(task, r)
    await updated([next], what)
    const before = task[field]
    offer(`${fieldLabel(field)}: ${what.label}`, 'success', before === undefined
      ? null
      : async (): Promise<UndoOutcome> => {
        const back: TaskChange = { field, value: before, label: '' }
        try {
          const version = latestOurs(task.id, r.version)
          const saved = await patchOne(task.id, { version, [field]: before })
          wrote(task.id, version, saved.version)
          await updated([fresh(next, saved)], back)
          return { done: 1, total: 1, stale: 0 }
        }
        catch (e) {
          if (errorCode(e) !== 'stale') throw e
          await reread(next, back)
          return { done: 0, total: 1, stale: 1 }
        }
      })
    if (field === 'status' && typeof value === 'string') await timer.afterStatusChange(task.id, value)
  }

  async function changeMany(todo: readonly TaskRef[], what: TaskChange) {
    const { field, value } = what
    let results: BulkResult[]
    try { results = (await patchMany(todo.map(x => ({ id: x.id, version: x.version })), { [field]: value })).results }
    catch (e) { toasts.error(e); await opts.reload?.(); return }
    const byId = new Map(results.map(r => [r.id, r]))
    const done = todo.filter(x => byId.get(x.id)?.ok)
    const clashed = todo.filter(x => byId.get(x.id)?.code === 'stale')
    const failed = todo.length - done.length - clashed.length
    const changed = done.map(x => ({ ...x, [field]: value, version: byId.get(x.id)!.version ?? x.version }))
    if (changed.length) opts.onUpdated?.(changed, what)
    if (clashed.length || failed || !opts.onUpdated) await opts.reload?.()

    const said = `${fieldLabel(field)}: ${what.label}`
    let message = done.length === todo.length
      ? (field === 'assigneeId'
          ? (value === null ? t('taskKeys.bulk.unassigned', { n: done.length }) : t('taskKeys.bulk.assigned', { n: done.length, name: what.label }))
          : t('taskKeys.bulk.set', { n: done.length, change: said }))
      : done.length
        ? t('taskKeys.bulk.partial', { done: done.length, n: todo.length, change: said })
        : t('taskKeys.bulk.noneApplied')
    const titles = clashed.map(x => x.title).filter(Boolean).join(', ')
    if (clashed.length) message += ` ${titles ? t('taskKeys.bulk.clashedNamed', { titles }, clashed.length) : t('taskKeys.bulk.clashed', { n: clashed.length }, clashed.length)}`
    if (failed) message += ` ${t('taskKeys.bulk.failed', { n: failed }, failed)}`
    const undoable = done.length > 0 && done.every(x => x[field] !== undefined)
    offer(message, done.length === todo.length ? 'success' : 'warning', !undoable
      ? null
      : async (): Promise<UndoOutcome> => {
        // One call per previous value (the route takes one `set`), each task with the version it got.
        const groups = new Map<string, TaskRef[]>()
        for (const x of changed) {
          const k = JSON.stringify(todo.find(o => o.id === x.id)![field])
          groups.set(k, [...(groups.get(k) ?? []), x])
        }
        let ok = 0
        let stale = 0
        const reverted: TaskRef[] = []
        for (const [k, items] of groups) {
          const prev = JSON.parse(k) as string | number | null
          const res = await patchMany(items.map(x => ({ id: x.id, version: latestOurs(x.id, x.version) })), { [field]: prev })
          for (const r of res.results) {
            const x = items.find(i => i.id === r.id)
            if (r.ok && x) { ok++; reverted.push({ ...x, [field]: prev, version: r.version ?? x.version }) }
            else if (r.code === 'stale') stale++
          }
        }
        if (reverted.length) opts.onUpdated?.(reverted, { field, value: null, label: '' })
        if (ok < changed.length || !opts.onUpdated) await opts.reload?.()
        return { done: ok, total: changed.length, stale }
      })
    const running = timer.state.value?.current?.taskId
    if (field === 'status' && typeof value === 'string' && running && done.some(x => x.id === running)) await timer.afterStatusChange(running, value)
  }

  /** The toast after a change, with «Desfés» when it can be undone (and ⌘Z while it is on screen). */
  function offer(message: string, kind: 'success' | 'warning', inverse: (() => Promise<UndoOutcome>) | null) {
    if (undoToast.value !== null) toasts.dismiss(undoToast.value)
    undoToast.value = null
    if (!inverse) { toasts[kind](message); return }
    undo.push({ message, undo: inverse })
    undoToast.value = toasts[kind](message, { action: { label: t('taskKeys.undo'), keys: 'mod+z', run: undoLast } })
  }

  async function undoLast() {
    if (undo.running.value) return
    const id = undoToast.value
    undoToast.value = null
    if (id !== null) toasts.dismiss(id)
    const back = focusBack
    const r = await undo.undo()
    if (!r) return
    const again = () => (undo.stack.value.length ? { action: { label: t('taskKeys.undo'), keys: 'mod+z', run: undoLast } } : {})
    if (r.ok) {
      const o = r.value as UndoOutcome
      const text = o.done === o.total
        ? t('taskKeys.undone', { message: r.message })
        : o.done
          ? `${t('taskKeys.undonePartial', { done: o.done, n: o.total })} ${t('taskKeys.undoStaleSome', { n: o.stale }, o.stale)}`
          : t('taskKeys.undoStale', o.total)
      undoToast.value = toasts[o.done === o.total ? 'success' : 'warning'](text, again())
    }
    // A failure that may pass (the network): the same entry is offered again.
    else undoToast.value = toasts.warning(t('taskKeys.undoFailed'), again())
    if (back?.isConnected && (document.activeElement === document.body || !document.activeElement)) back.focus()
  }

  if (opts.keys !== false) {
    const scope = opts.scope ?? 'list'
    register([
      ...ACTIONS.filter(a => a.action !== 'open' || opts.open).map(a => ({
        name: `task.${a.action}`, keys: [a.key], scope, group: 'task' as const,
        get label() { return actionLabel(a.action, 1) },
        when: () => !busy.value && applies(a), run: () => run(a.action),
      })),
    ])
  }
  // ⌘Z while the toast has something to undo, whoever made the change: a change from ⌘K on a page with no list (the
  // palette has no letters) is undone too. The stack and the toast are shared, so any instance's entry undoes the last.
  register([{ name: 'task.undo', keys: ['mod+z'], scope: opts.keys === false ? 'global' : (opts.scope ?? 'list'), group: 'task' as const, get label() { return t('taskKeys.actions.undo') }, when: () => ownsUndo.value, run: undoLast }])

  /** The actions that apply to the current task(s) now, with their letter: for ⌘K's actions and for buttons. */
  const actions = computed(() => {
    const list = targets()
    return ACTIONS.filter(a => applies(a, list)).map(a => ({ action: a.action, key: a.key, label: actionLabel(a.action, list.length), aria: aria(a.key), run: () => run(a.action) }))
  })

  return { run, actions, busy, undo: undoLast, canUndo: undoVisible }
}
