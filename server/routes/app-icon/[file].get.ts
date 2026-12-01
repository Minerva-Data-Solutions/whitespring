// The installation's own app icon (installable-app OR-2): public, like the manifest that points at it (the operating
// system and the sign-in page ask without a session). The address carries the content hash, so it never changes.
import { resolveAppIcon } from '../../services/app-identity'

export default defineEventHandler(async (event) => {
  const icon = await resolveAppIcon(getRouterParam(event, 'file') ?? '')
  if (!icon) throw createError({ statusCode: 404, statusMessage: 'not_found' })
  if ('redirect' in icon) {
    // An address that is no longer current: where the icon is now. Never cached, so it follows the next change too.
    setHeader(event, 'Cache-Control', 'no-store')
    return sendRedirect(event, icon.redirect, 302)
  }
  setHeaders(event, { 'Content-Type': 'image/png', 'Content-Length': String(icon.bytes.length), 'Cache-Control': 'public, max-age=31536000, immutable', 'Content-Security-Policy': "default-src 'none'" })
  return icon.bytes
})
