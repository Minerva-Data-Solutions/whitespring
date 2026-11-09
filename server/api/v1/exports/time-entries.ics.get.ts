import { timeEntriesIcs } from '../../../services/calendar'

export default defineActorHandler(async (event, actor) => sendFile(event, await timeEntriesIcs(actor), 'text/calendar; charset=utf-8', 'whitespring-time.ics'))
