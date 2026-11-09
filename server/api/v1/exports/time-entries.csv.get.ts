import { z } from 'zod'
import { timeEntriesCsv } from '../../../services/exports'

const Q = z.object({ userId: z.string().optional(), from: instant.optional(), to: instant.optional(), projectId: id.optional() })
export default defineActorHandler(async (event, actor) =>
  sendFile(event, await timeEntriesCsv(actor, await getValidatedQuery(event, Q.parse)), 'text/csv; charset=utf-8', 'time-entries.csv'))
