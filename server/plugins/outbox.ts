// Sends queued email every 15 s while SMTP is configured (us-diari 01). No SMTP = the worker never starts.
import { processOutbox, smtpConfig } from '../services/mail'

export default defineNitroPlugin(() => {
  if (!smtpConfig() || process.env.NODE_ENV === 'test') return
  let running = false
  const tick = async () => {
    if (running) return
    running = true
    try { await processOutbox() }
    catch (err) { console.error('[mail] outbox run failed', (err as { code?: string }).code ?? 'error') }
    finally { running = false }
  }
  const timer = setInterval(tick, 15_000)
  timer.unref?.()
})
