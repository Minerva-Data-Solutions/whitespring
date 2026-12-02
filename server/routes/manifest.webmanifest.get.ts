// The web app manifest (installable-app OR-1): public, no cookies read, the same for everyone. Outside /api so it does
// not inherit `no-store`; a short max-age keeps a renamed or re-iconed installation from waiting long.
import { getManifest } from '../services/app-identity'

export default defineEventHandler(async (event) => {
  setHeaders(event, { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'public, max-age=600' })
  return JSON.stringify(await getManifest())
})
