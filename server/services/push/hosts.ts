// The push services Whitespring sends to (installable-app 03 §4). The endpoint comes from a browser, so without this
// list any signed-in person could make the server POST to a host of their choice. Checked when a device is registered
// and again before every send; `safeFetch` (public https, no rebinding, no redirects) is the second defence.
const EXACT = new Set([
  'fcm.googleapis.com', // Chrome and Chromium browsers (stable)
  'jmt17.google.com', // Chrome Beta, Dev and Canary
  'updates.push.services.mozilla.com', // Firefox
])
const SUFFIXES = [
  '.push.apple.com', // Safari, and web apps on the iOS and iPadOS Home Screen
  '.notify.windows.com', // Edge
]

/** https, default port, no credentials, and a host of the closed list (a suffix means «ends with», never «contains»). */
export function allowedPushEndpoint(endpoint: string) {
  if (endpoint.length > 2048) return false
  let u: URL
  try { u = new URL(endpoint) }
  catch { return false }
  if (u.protocol !== 'https:' || u.port || u.username || u.password) return false
  return EXACT.has(u.hostname) || SUFFIXES.some(s => u.hostname.endsWith(s) && u.hostname.length > s.length)
}
