// Keeps the browser's install offer for «Instal·la l'app» (composables/useInstall.ts): it arrives before any page asks.
export default defineNuxtPlugin(() => listenForInstall())
