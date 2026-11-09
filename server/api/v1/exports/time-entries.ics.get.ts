import { routes } from '../../../contracts/routes'
import { timeEntriesIcs } from '../../../services/calendar'

export default defineApi(routes.exportEntriesIcs, async ({ event, actor }) => sendFile(event, await timeEntriesIcs(actor!), 'text/calendar; charset=utf-8', 'whitespring-time.ics'))
