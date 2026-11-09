import { z } from 'zod'
import { listProjects } from '../../../services/projects'

const Q = z.object({
  status: csvList(['draft', 'active', 'on_hold', 'completed', 'archived'] as const),
  areaId: id.optional(), clientId: id.optional(), q: z.string().max(100).optional(),
})
export default defineActorHandler(async (event, actor) => listProjects(actor, await getValidatedQuery(event, Q.parse)))
