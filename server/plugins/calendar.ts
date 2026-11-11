// Calendar sync worker (calendari-real 03): every 30 s, queue the busy refreshes that are due and run waiting jobs.
// Off in tests and with WHITESPRING_SCHEDULER=off; idle when nobody has a calendar connected.
import { processCalendarJobs, scheduleBusyRefreshes } from '../services/calendar-sync/sync'
import { encryptionAvailable } from '../services/calendar-sync/crypto'

export default defineNitroPlugin(() => {
  if (process.env.NODE_ENV === 'test' || process.env.WHITESPRING_SCHEDULER === 'off' || !encryptionAvailable()) return
  let running = false
  const tick = async () => {
    if (running) return
    running = true
    try {
      await scheduleBusyRefreshes()
      await processCalendarJobs()
    }
    catch (err) { console.error('[calendar] worker run failed', (err as { code?: string }).code ?? (err as Error).name) }
    finally { running = false }
  }
  setTimeout(tick, 5_000).unref?.()
  setInterval(tick, 30_000).unref?.()
})
