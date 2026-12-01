import { offlinePage } from '../services/offline-page'

// The «Sense connexió» page the service worker keeps (installable-app 05). Public and the same for everyone: no
// session is read. Never from a cache on the way: the worker fetches it once, when it is installed.
export default defineEventHandler(async (event) => {
  setHeader(event, 'Content-Type', 'text/html; charset=utf-8')
  setHeader(event, 'Cache-Control', 'no-store')
  return offlinePage()
})
