// Unsaved edits in the forms of a page with several views (the project page, ui-review projectes ronda 2): each form
// registers a `dirty` getter while it is on screen; the page asks before a change of view, «back»/«forward» or leaving
// would throw that text away. Pages without a registry (the same component elsewhere) simply ignore it.
import type { InjectionKey } from 'vue'

type Registry = Map<string, () => boolean>
const KEY: InjectionKey<Registry> = Symbol('unsaved-forms')

// The pages on screen that keep a registry (browser only, filled on mount): what the app shell asks before it reloads
// data or the whole page by itself (connection back, new version).
const pages = new Set<() => boolean>()
/** Whether any form registered on the page in view has unsaved edits right now. */
export const hasUnsavedEdits = () => [...pages].some(dirty => dirty())

/** On the page: the registry, and whether any registered form has unsaved edits right now (reactive). */
export function provideUnsaved() {
  const forms: Registry = reactive(new Map())
  provide(KEY, forms)
  const dirty = computed(() => [...forms.values()].some(f => f()))
  const get = () => dirty.value
  onMounted(() => pages.add(get))
  onBeforeUnmount(() => pages.delete(get))
  return { dirty }
}

/** In a form: register while mounted. `dirty` should read reactive state, so the page's indicator follows it. */
export function useUnsavedForm(dirty: () => boolean) {
  const forms = inject(KEY, null)
  if (!forms) return
  const id = useId()
  forms.set(id, dirty)
  onBeforeUnmount(() => forms.delete(id))
}

/**
 * Before replacing or closing a form inside the same view (another milestone, another upload, another rule, Esc):
 * resolves true at once when nothing would be lost, otherwise asks the same question as the page does.
 */
export function useDiscard() {
  const { t } = useI18n()
  const { confirm } = useConfirm()
  return async (dirty: boolean) => !dirty || await confirm({ title: t('projectView.discardTitle'), text: t('projectView.discardText'), confirmLabel: t('projectView.discardConfirm'), danger: true })
}
