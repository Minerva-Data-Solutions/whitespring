// Automation worker (automatitzacions 05): every 5 s, turn new events into runs and execute them. Off in tests and with
// WHITESPRING_SCHEDULER=off (then no rule runs). Several replicas are safe (SKIP LOCKED, one run per rule and event,
// one firing per mark).
import { closeInterruptedRuns, purgeAutomations, runAutomations } from '../services/automations/runner'
import { runTimeRules } from '../services/automations/schedule'
import { processWebhookDeliveries } from '../services/automations/webhooks'

export default defineNitroPlugin(() => {
  if (process.env.NODE_ENV === 'test' || process.env.WHITESPRING_SCHEDULER === 'off') return
  let running = false
  let ticks = 0
  const tick = async () => {
    if (running) return
    running = true
    try {
      if (ticks++ % 60 === 0) await closeInterruptedRuns()
      // Time-based rules every minute (schedules, due dates at 08:00, hours thresholds).
      if (ticks % 12 === 1) await runTimeRules()
      // Clean-up once a day (and shortly after start).
      if (ticks % 17_280 === 3) await purgeAutomations()
      await runAutomations()
      await processWebhookDeliveries()
    }
    catch (err) { console.error('[automations] worker run failed', (err as { code?: string }).code ?? (err as Error).name) }
    finally { running = false }
  }
  setTimeout(tick, 5_000).unref?.()
  setInterval(tick, 5_000).unref?.()
})
