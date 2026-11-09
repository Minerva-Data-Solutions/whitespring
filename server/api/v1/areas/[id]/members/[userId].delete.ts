import { setAreaMember } from '../../../../../services/areas'

export default defineActorHandler(async (event, actor) => {
  await setAreaMember(actor, id.parse(getRouterParam(event, 'id')), getRouterParam(event, 'userId')!, false)
  return { ok: true }
})
