import { deleteMilestone } from '../../../../../services/projects'

export default defineActorHandler(async (event, actor) => {
  await deleteMilestone(actor, id.parse(getRouterParam(event, 'id')), id.parse(getRouterParam(event, 'mid')))
  return { ok: true }
})
