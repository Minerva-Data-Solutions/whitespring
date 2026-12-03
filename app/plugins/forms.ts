// Two behaviours every form and tab row shares, as directives, so no screen has to remember them.
import type { Directive, Ref } from 'vue'

type SubmitHandler = (ev: SubmitEvent) => unknown
const handlers = new WeakMap<HTMLFormElement, { handler: SubmitHandler, listener: (ev: SubmitEvent) => void }>()

/**
 * `<form v-submit="save">`: one submission at a time. While `save` is on its way a second click or Enter is ignored and
 * what the form holds cannot change: text fields are read-only, and choices (selects, checkboxes, radios, files) take
 * neither clicks — on the control or on its label — nor value-changing keys. So the answer always matches what is on screen, and
 * nothing typed meanwhile is wiped. The form stays in the accessibility tree (no `inert`, nothing disabled: focus
 * does not move, Tab and «Cancel·la» still work); it is marked `aria-busy` and the live region says «S'està enviant…»
 * (see ToastStack).
 */
/** Controls whose value `readOnly` does not protect. */
const CHOICES = 'select, input[type="checkbox"], input[type="radio"], input[type="file"], input[type="color"], input[type="range"]'
const holdChoices = (ev: KeyboardEvent) => {
  if (ev.key !== 'Tab' && ev.key !== 'Escape' && ev.target instanceof Element && ev.target.matches(CHOICES)) ev.preventDefault()
}
/** A click on a choice — or on its label, which activates it just the same — does nothing while the form is sent. */
const holdChoiceClicks = (ev: MouseEvent) => {
  if (!(ev.target instanceof Element)) return
  const control = ev.target.matches(CHOICES) ? ev.target : ev.target.closest('label')?.control
  if (control?.matches(CHOICES)) ev.preventDefault()
}
const submitDirective = (sending: Ref<number>): Directive<HTMLFormElement, SubmitHandler> => ({
  mounted(form, binding) {
    const listener = async (ev: SubmitEvent) => {
      ev.preventDefault()
      if (form.hasAttribute('aria-busy')) return
      const fields = [...form.elements].filter((el): el is HTMLInputElement | HTMLTextAreaElement => (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && !el.readOnly)
      form.setAttribute('aria-busy', 'true')
      for (const el of fields) el.readOnly = true
      form.addEventListener('keydown', holdChoices, true)
      form.addEventListener('click', holdChoiceClicks, true)
      sending.value++
      try { await handlers.get(form)?.handler(ev) }
      finally {
        form.removeAttribute('aria-busy')
        for (const el of fields) el.readOnly = false
        form.removeEventListener('keydown', holdChoices, true)
        form.removeEventListener('click', holdChoiceClicks, true)
        sending.value--
      }
    }
    handlers.set(form, { handler: binding.value, listener })
    form.addEventListener('submit', listener)
  },
  updated(form, binding) {
    const entry = handlers.get(form)
    if (entry) entry.handler = binding.value
  },
  beforeUnmount(form) {
    const entry = handlers.get(form)
    if (entry) form.removeEventListener('submit', entry.listener)
    handlers.delete(form)
  },
  getSSRProps: () => ({}),
})

const watchers = new WeakMap<HTMLElement, () => void>()
const revealed = new WeakMap<HTMLElement, Element>()
/** Scrolls the selected tab into the row when it changes (a phone opening on «Actius» sees it), never the page. */
function revealSelected(el: HTMLElement) {
  const tab = el.querySelector('[aria-selected="true"]')
  if (!tab || revealed.get(el) === tab) return
  revealed.set(el, tab)
  const row = el.getBoundingClientRect()
  const box = tab.getBoundingClientRect()
  if (box.right > row.right) el.scrollLeft += box.right - row.right + 24
  else if (box.left < row.left) el.scrollLeft -= row.left - box.left + 24
}
/**
 * `<div v-more>` on a row that scrolls sideways: sets `data-more` while there is content to the right, so the fade
 * that hints at it (see `.tabs-border[data-more]`) disappears once the end is reached; a tablist's selected tab is kept
 * in view when it changes.
 */
const vMore: Directive<HTMLElement> = {
  mounted(el) {
    const update = () => el.toggleAttribute('data-more', el.scrollLeft + el.clientWidth < el.scrollWidth - 2)
    el.addEventListener('scroll', update, { passive: true })
    const resize = new ResizeObserver(update)
    resize.observe(el)
    watchers.set(el, () => { el.removeEventListener('scroll', update); resize.disconnect() })
    revealSelected(el)
    update()
  },
  updated(el) {
    revealSelected(el)
    el.toggleAttribute('data-more', el.scrollLeft + el.clientWidth < el.scrollWidth - 2)
  },
  beforeUnmount(el) { watchers.get(el)?.(); watchers.delete(el) },
  getSSRProps: () => ({}),
}

declare module 'vue' {
  interface GlobalDirectives { vSubmit: Directive<HTMLFormElement, SubmitHandler>, vMore: typeof vMore }
}

export default defineNuxtPlugin((nuxtApp) => {
  // The counter lives in Nuxt state so the layout's live region can announce «sending» (see ToastStack).
  nuxtApp.vueApp.directive('submit', submitDirective(useState('forms-sending', () => 0)))
  nuxtApp.vueApp.directive('more', vMore)
})
