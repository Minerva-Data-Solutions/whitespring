import { clamdConfig } from '../../services/antivirus'
import { smtpConfig } from '../../services/mail'
import { routes } from '../../contracts/routes'

// Honest integration status (A17). Email is real when SMTP is configured; the rest are not connectors.
export default defineApi(routes.integrations, () => [
  { key: 'email', status: smtpConfig() ? 'configured' : 'not_configured_email' },
  { key: 'antivirus', status: clamdConfig() ? 'configured_antivirus' : 'not_configured_antivirus' },
  { key: 'calendar', status: 'export_only' },
  { key: 'akaunting', status: 'not_configured' },
  { key: 'minervaly', status: 'not_configured' },
])
