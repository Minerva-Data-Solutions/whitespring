/**
 * What is known before sign-in: brand, colour and the app's icon and short name (`GET /api/v1/settings/public`).
 * One shared request under its own key, so refreshing it in one place (a new app icon in Settings) reaches everyone
 * who reads it (the favicon in app.vue). A bare `useFetch` of the same address would keep a copy per call site.
 */
export const usePublicSettings = () => useFetch('/api/v1/settings/public', { key: 'public-settings' })
