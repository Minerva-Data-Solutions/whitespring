import { z } from 'zod'
import { dailyTotals } from '../../../services/time'

// Closed hours per local day in [fromDate, toDate) for the actor or another visible person.
const Q = z.object({ fromDate: dateOnly, toDate: dateOnly, userId: z.string().optional() })
export default defineActorHandler(async (event, actor) => dailyTotals(actor, await getValidatedQuery(event, Q.parse)))
