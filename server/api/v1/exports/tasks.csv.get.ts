import { z } from 'zod'
import { tasksCsv } from '../../../services/exports'

export default defineActorHandler(async (event, actor) => {
  const { projectId } = await getValidatedQuery(event, z.object({ projectId: id.optional() }).parse)
  return sendFile(event, await tasksCsv(actor, projectId), 'text/csv; charset=utf-8', 'tasks.csv')
})
