import { z } from 'zod'
import { listBlocks } from '../../../services/planning'

const Q = z.object({ from: instant, to: instant, userId: z.string().optional() })
export default defineActorHandler(async (event, actor) => listBlocks(actor, await getValidatedQuery(event, Q.parse)))
