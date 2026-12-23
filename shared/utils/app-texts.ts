// Where the browser reads the app's texts (@nuxtjs/i18n's messages route). The address carries a hash of the message
// files, so the page can ask for them ahead of its scripts and the browser can keep them until a release changes one.

// Defined at build time by @nuxtjs/i18n, per locale, for the page and for the server.
declare const __I18N_LOCALE_HASHES__: Record<string, string>

export const appTextsPath = (locale: 'ca' | 'en') => `/_i18n/${__I18N_LOCALE_HASHES__[locale]}/${locale}/messages.json`
