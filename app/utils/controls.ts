/**
 * For a control that shows server data one-way (`:value` / `:checked`) and asks the API to change it. Both helpers
 * return what the person chose and put the control back on the current value, so it only moves when the reloaded data
 * says so: a refused change leaves it where it was instead of showing something that is not true.
 */
export function askedValue(ev: Event, current: string | null | undefined) {
  const el = ev.target as HTMLInputElement | HTMLSelectElement
  const asked = el.value
  el.value = current ?? ''
  return asked
}

export function askedChecked(ev: Event, current: boolean | null | undefined) {
  const el = ev.target as HTMLInputElement
  const asked = el.checked
  el.checked = !!current
  return asked
}
