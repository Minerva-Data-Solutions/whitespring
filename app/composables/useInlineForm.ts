/**
 * A form that opens on demand inside a list (payroll-dividends: employees, partners, payrolls, distributions): «Nou …»
 * opens it empty (a second press closes it), «Edita» opens it with a record, and closing it (Esc, «Cancel·la» or saving)
 * gives the focus back to «Nou …» (`opener`, bound with `ref`). `load` fills the fields for a record or empties them.
 * Opening puts the focus on the first field of `formEl` (a form component keyed by its record does it itself when it
 * mounts). `resetOn`: what closes it when it changes (the company).
 */
export function useInlineForm<T>(opts: { load?: (record: T | null) => void, resetOn?: () => unknown, formEl?: Ref<HTMLElement | null | undefined> } = {}) {
  const open = ref(false)
  const editing = shallowRef<T | null>(null)
  const opener = ref<HTMLButtonElement>()
  function show(record: T | null) {
    editing.value = record
    opts.load?.(record)
    open.value = true
    void nextTick(() => opts.formEl?.value?.querySelector<HTMLElement>('input, select, textarea')?.focus())
  }
  function close() {
    open.value = false
    editing.value = null
    void nextTick(() => opener.value?.focus())
  }
  const openNew = () => (open.value && !editing.value ? close() : show(null))
  if (opts.resetOn) watch(opts.resetOn, () => { open.value = false; editing.value = null })
  return { open, editing, opener, openNew, edit: (record: T) => show(record), close }
}
