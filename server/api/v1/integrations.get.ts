// Honest integration status (A17). Nothing here is a working connector in v0.1.0.
export default defineActorHandler(() => [
  { key: 'email', status: 'not_available' },
  { key: 'calendar', status: 'export_only' },
  { key: 'akaunting', status: 'not_configured' },
  { key: 'minervaly', status: 'not_configured' },
])
