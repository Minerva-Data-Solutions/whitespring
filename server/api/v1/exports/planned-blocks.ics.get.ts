import { routes } from '../../../contracts/routes'
import { plannedBlocksIcs } from '../../../services/calendar'

export default defineApi(routes.exportBlocksIcs, async ({ event, actor }) => sendFile(event, await plannedBlocksIcs(actor!), 'text/calendar; charset=utf-8', 'whitespring-planning.ics'))
