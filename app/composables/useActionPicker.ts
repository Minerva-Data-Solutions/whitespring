// The keyboard action picker (keyboard-first OR-3): one `TaskActionPicker` mounted in the layout, opened from anywhere.
//
//   const picked = await useActionPicker().open({ mode: 'status', current: 'pending', subject: 'Maquetar la fitxa' })
//   if (picked) …            // { value, label }: value is what the API takes (status, user id, 'YYYY-MM-DD', minutes)
//                            // or null (unassigned, no due date, no estimate); label is what to say («En revisió»)
//
// It resolves with null when it is closed without choosing (Esc, the backdrop), and with null too if another `open`
// replaces it. Picking the value the task already has still resolves: the caller decides it is no change.
export type PickerMode = 'status' | 'assignee' | 'priority' | 'estimate' | 'due'
export interface PickerRequest {
  mode: PickerMode
  /** The task's value (one task, or several that share it); undefined when they differ or it is not known. */
  current?: string | number | null
  /** What it acts on, for the heading: a task's title, or «3 tasques». */
  subject?: string
}
export interface Picked { value: string | number | null, label: string }

let resolver: ((p: Picked | null) => void) | null = null

export function useActionPicker() {
  const request = useState<(PickerRequest & { seq: number }) | null>('action-picker', () => null)
  function settle(p: Picked | null) {
    const r = resolver
    resolver = null
    request.value = null
    r?.(p)
  }
  function open(req: PickerRequest) {
    settle(null)
    return new Promise<Picked | null>((resolve) => {
      resolver = resolve
      request.value = { ...req, seq: Date.now() }
    })
  }
  return { request, open, settle }
}
