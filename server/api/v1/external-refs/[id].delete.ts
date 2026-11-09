import { removeExternalRef } from '../../../services/projects'

export default defineActorHandler(async (event, actor) => {
  await removeExternalRef(actor, id.parse(getRouterParam(event, 'id')))
  return { ok: true }
})
