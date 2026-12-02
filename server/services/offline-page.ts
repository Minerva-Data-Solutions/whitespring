// The «Sense connexió» page (installable-app 05): what the service worker shows when a page load finds no network.
// It is the only thing the worker keeps on the device, so it stands alone — no build file, font, image or link — and
// says nothing about anyone: only the installation's name. Light or dark follows the device.
import ca from '../../i18n/locales/ca.json'
import { APP_SURFACE } from '../../shared/utils/installed-app'
import { getSettings } from './settings'

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' })[c]!)

export async function offlinePage() {
  const { brandName } = await getSettings()
  const t = ca.connection.offlinePage
  const brand = esc(brandName)
  const { light, dark } = APP_SURFACE
  return `<!doctype html>
<html lang="ca">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta name="theme-color" content="${light}" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="${dark}" media="(prefers-color-scheme: dark)">
<title>${esc(t.title)} · ${brand}</title>
<style>
:root { color-scheme: light dark; --bg: ${light}; --fg: ${dark}; }
@media (prefers-color-scheme: dark) { :root { --bg: ${dark}; --fg: ${light}; } }
* { box-sizing: border-box; }
body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 1.5rem; background: var(--bg); color: var(--fg); font: 1rem/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
main { max-width: 26rem; text-align: center; }
svg { width: 3rem; height: 3rem; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
h1 { margin: 1rem 0 .5rem; font-size: 1.5rem; line-height: 1.2; }
p { margin: 0 0 1.5rem; }
button { font: inherit; font-weight: 600; min-height: 2.75rem; padding: .5rem 1.25rem; color: var(--fg); background: transparent; border: 2px solid var(--fg); border-radius: .5rem; cursor: pointer; }
button:focus-visible { outline: 3px solid var(--fg); outline-offset: 3px; }
small { display: block; margin-top: 2rem; opacity: .8; }
</style>
</head>
<body>
<main>
<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4l17 17M5 12.5a10 10 0 0 1 3-2M11.5 9a10 10 0 0 1 7.5 3.5M8.5 16a5 5 0 0 1 4-1.4"/><circle cx="12" cy="19" r=".75"/></svg>
<h1>${esc(t.title)}</h1>
<p>${esc(t.text).replace('{brand}', brand)}</p>
<button type="button" id="retry">${esc(t.retry)}</button>
<small>${brand}</small>
</main>
<script>
(function () {
  // Served in place of the page that was asked for: loading it again is the retry. Opened by its own address, go home.
  function again() { if (location.pathname === '/offline') location.replace('/'); else location.reload() }
  document.getElementById('retry').addEventListener('click', again)
  window.addEventListener('online', again)
  // The device may say «online» on a network that does not reach the server: ask now and then.
  setInterval(function () { fetch('/health', { cache: 'no-store' }).then(function (r) { if (r.ok) again() }, function () {}) }, 15000)
})()
</script>
</body>
</html>
`
}
