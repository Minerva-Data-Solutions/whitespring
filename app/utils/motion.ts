/** Whether the person asked for less motion (`prefers-reduced-motion: reduce`); always false on the server. */
export const reducedMotion = () => import.meta.client && window.matchMedia('(prefers-reduced-motion: reduce)').matches
