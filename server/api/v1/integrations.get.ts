import { routes } from '../../contracts/routes'

// Honest integration status (A17). Nothing here is a working connector.
export default defineApi(routes.integrations, () => [
  { key: 'email', status: 'not_available' },
  { key: 'calendar', status: 'export_only' },
  { key: 'akaunting', status: 'not_configured' },
  { key: 'minervaly', status: 'not_configured' },
])
