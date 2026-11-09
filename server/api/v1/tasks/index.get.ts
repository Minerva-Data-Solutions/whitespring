import { z } from 'zod'
import { listTasks } from '../../../services/tasks'

const Q = z.object({
  projectId: id.optional(), assigneeId: z.string().optional(), q: z.string().max(100).optional(), dueBefore: dateOnly.optional(),
  status: csvList(['pending', 'ready', 'in_progress', 'blocked', 'in_review', 'done', 'cancelled'] as const),
})
export default defineActorHandler(async (event, actor) => listTasks(actor, await getValidatedQuery(event, Q.parse)))
