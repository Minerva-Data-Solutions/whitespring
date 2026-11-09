import { plannedBlocksIcs } from '../../../services/calendar'

export default defineActorHandler(async (event, actor) => sendFile(event, await plannedBlocksIcs(actor), 'text/calendar; charset=utf-8', 'whitespring-planning.ics'))
