// The installed app (installable-app 07): the two facts the server and the browser must agree on.

/**
 * The app's surface tone in each theme: `--color-base-100` in app/assets/css/main.css (keep in step). The installed
 * window, the status bar and the «Sense connexió» page take it instead of the brand colour, so they blend with the
 * header; the browser also draws the iOS and «maskable» icon files on the light one.
 */
export const APP_SURFACE = { light: '#fbf8f2', dark: '#24211e' } as const

/** The four files of an uploaded app icon weigh at most this together (`icon_too_large`); the browser checks first. */
export const APP_ICON_MAX_BYTES = 1_000_000
