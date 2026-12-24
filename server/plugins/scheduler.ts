// In-process schedule for notifications (us-diari 02): every 5 minutes, long-session alerts; from 07:00 local time, the
// daily due-soon digest (idempotent per day, so repeated runs and several replicas never send twice); from 08:00 on the
// first working day of a month, the month-close notices (once per month); from 08:00, overdue invoices and expenses
// to pay (once per invoice or expense), and recurring expenses (notice before, the expense to confirm on the day, once
// per renewal), and recurring invoices (one document per contract period). Project health runs at most once an hour
// per project (notice to the owner when it worsens, once a day). Files a client uploaded to an ask and never sent are
// deleted after a day.
// No external cron.
import { toZoned } from '../../shared/utils/tz'
import { runDueDigest, runLongSessionCheck } from '../services/notifications'
import { runGoalNotices } from '../services/goals/notices'
import { runMonthCloseNotices } from '../services/month-close-notices'
import { runExpenseOverdueNotices, runInvoiceOverdueNotices } from '../services/accounting/overdue-notices'
import { runRecurringExpenses } from '../services/accounting/recurring'
import { runRecurringInvoices } from '../services/accounting/recurring-invoice-job'
import { runHourBankNotices } from '../services/hour-bank-notices'
import { runCapacityNotices } from '../services/capacity/notices'
import { runNextStepNotices } from '../services/pipeline/next-steps'
import { expireProposals } from '../services/proposals'
import { runHealthCheck } from '../services/health/check'
import { runUnsentAnswerCleanup } from '../services/portal/asks'
import { getSettings } from '../services/settings'
import { expireActions, purgeExpiredThreads } from '../services/assistant/threads'

export default defineNitroPlugin(() => {
  if (process.env.NODE_ENV === 'test' || process.env.WHITESPRING_SCHEDULER === 'off') return
  let running = false
  const tick = async () => {
    if (running) return
    running = true
    try {
      await runLongSessionCheck()
      await expireProposals()
      await expireActions()
      await purgeExpiredThreads()
      await runUnsentAnswerCleanup()
      await runNextStepNotices()
      await runGoalNotices()
      await runMonthCloseNotices()
      await runHourBankNotices()
      await runCapacityNotices()
      await runInvoiceOverdueNotices()
      await runExpenseOverdueNotices()
      await runRecurringExpenses()
      await runRecurringInvoices()
      await runHealthCheck()
      const { timezone } = await getSettings()
      if (toZoned(new Date(), timezone).minutes >= 7 * 60) await runDueDigest()
    }
    catch (err) { console.error('[scheduler] run failed', (err as { code?: string }).code ?? (err as Error).name) }
    finally { running = false }
  }
  setTimeout(tick, 30_000).unref?.()
  setInterval(tick, 5 * 60_000).unref?.()
})
