import { clamdConfig } from '../../services/antivirus'
import { smtpConfig } from '../../services/mail'
import { oauthEnabled } from '../../services/oauth'
import { calendarAvailability } from '../../services/calendar-sync/connections'
import { webhooksAvailable } from '../../services/automations/webhooks'
import { assistantIntegration } from '../../services/assistant/settings'
import { typstVersion } from '../../services/accounting/pdf'
import { vapidStatus } from '../../services/push/vapid'

function calendarStatus() {
  const a = calendarAvailability()
  return a.google ? 'calendar_google_caldav' : a.caldav ? 'calendar_caldav' : 'export_only'
}
import { routes } from '../../contracts/routes'

// Honest integration status (A17). Email is real when SMTP is configured; the rest are not connectors.
export default defineApi(routes.integrations, async () => {
  const typst = await typstVersion()
  return [
    { key: 'email', status: smtpConfig() ? 'configured' : 'not_configured_email' },
    { key: 'antivirus', status: clamdConfig() ? 'configured_antivirus' : 'not_configured_antivirus' },
    { key: 'mcp_oauth', status: oauthEnabled() ? 'configured_mcp_oauth' : 'not_configured_mcp_oauth' },
    { key: 'calendar', status: calendarStatus() },
    { key: 'webhooks', status: webhooksAvailable() ? 'configured_webhooks' : 'not_configured_webhooks' },
    { key: 'assistant', status: await assistantIntegration() },
    { key: 'push', status: vapidStatus() },
    { key: 'akaunting', status: 'not_configured' },
    { key: 'minervaly', status: 'not_configured' },
    // Invoice and quote PDFs (accounting OR-5): the Typst binary, TYPST_BIN or `typst` on the PATH.
    { key: 'pdf', status: typst ? 'configured_pdf' : 'not_configured_pdf', ...(typst ? { version: typst } : {}) },
  ]
})
