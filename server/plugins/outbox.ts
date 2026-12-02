// Background senders, every 15 s, each only while its feature is configured: queued email with SMTP (us-diari 01) and
// queued push notifications with VAPID keys (installable-app 06). Nothing configured = no worker and no request.
import { processOutbox, smtpConfig } from '../services/mail'
import { processPushOutbox } from '../services/push/outbox'
import { vapidConfig } from '../services/push/vapid'

function every15s(name: string, run: () => Promise<unknown>) {
  let running = false
  const tick = async () => {
    if (running) return
    running = true
    try { await run() }
    catch (err) { console.error(`[${name}] outbox run failed`, (err as { code?: string }).code ?? 'error') }
    finally { running = false }
  }
  const timer = setInterval(tick, 15_000)
  timer.unref?.()
}

export default defineNitroPlugin(() => {
  if (process.env.NODE_ENV === 'test') return
  if (smtpConfig()) every15s('mail', processOutbox)
  // WHITESPRING_SCHEDULER=off (the e2e server) also keeps the push queue still: no request to a push service from a test run.
  if (vapidConfig() && process.env.WHITESPRING_SCHEDULER !== 'off') every15s('push', processPushOutbox)
})
