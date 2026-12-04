/**
 * `product` when this page is served on the product's own site (`LANDING_HOSTS`, shared/utils/site.ts): the landing
 * of Whitespring, not an installation — no sign-in, no app to install, the product's own name and icon.
 * `app` everywhere else. Decided on the server (server/middleware/0-site.ts) and carried to the browser in the state.
 */
export function useSite() {
  return useState<'app' | 'product'>('site', () => (import.meta.server && useRequestEvent()?.context.site === 'product' ? 'product' : 'app'))
}
