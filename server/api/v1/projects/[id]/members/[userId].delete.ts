import { setProjectMember } from '../../../../../services/projects'

export default defineActorHandler(async (event, actor) => {
  await setProjectMember(actor, id.parse(getRouterParam(event, 'id')), getRouterParam(event, 'userId')!, false)
  return { ok: true }
})
