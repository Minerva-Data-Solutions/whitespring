/** POST without Nitro's route types (too deep for a URL in a variable): the answer's type is the caller's. */
const post = (url: string, body: object) => ($fetch as unknown as (u: string, o: object) => Promise<unknown>)(url, { method: 'POST', body })

/**
 * The server's calculation of a form while it is being typed (payroll-dividends: POST /accounting/payroll-preview and
 * /distribution-preview): `request()` is the body, or null while the form cannot be calculated yet. Debounced; an
 * answer to an older edit is dropped. `error` is the API's error (its `data.code` says what), shown by the form.
 */
export function useServerCalc<T>(url: string, request: () => object | null) {
  const result = ref<T | null>(null) as Ref<T | null>
  const state = ref<'idle' | 'pending' | 'invalid' | 'error'>('invalid')
  const error = ref<unknown>(null)
  let seq = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let asked = ''

  async function calculate(body: object) {
    const n = ++seq
    try {
      const r = await post(url, body)
      if (n !== seq) return
      result.value = r as T
      state.value = 'idle'
      error.value = null
    }
    catch (e) {
      if (n !== seq) return
      state.value = 'error'
      error.value = e
    }
  }
  watch(request, (body) => {
    clearTimeout(timer)
    const key = JSON.stringify(body)
    if (key === asked && state.value !== 'invalid') return
    asked = key
    seq++
    if (!body) { state.value = 'invalid'; result.value = null; return }
    state.value = 'pending'
    timer = setTimeout(() => calculate(body), 300)
  }, { deep: true, immediate: true })
  onBeforeUnmount(() => clearTimeout(timer))
  return { result, state, error }
}
