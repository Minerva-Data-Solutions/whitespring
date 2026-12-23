/** Whether the person asked for less motion (`prefers-reduced-motion: reduce`); always false on the server. */
export const reducedMotion = () => import.meta.client && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** For a `<TransitionGroup name="fold" @before-leave="foldRow">`: the leaving row's own height, so it can close to nothing. */
export const foldRow = (el: Element) => (el as HTMLElement).style.setProperty('--h', `${(el as HTMLElement).offsetHeight}px`)
