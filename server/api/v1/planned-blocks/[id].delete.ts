import { deleteBlock } from '../../../services/planning'

export default defineActorHandler(async (event, actor) => {
  await deleteBlock(actor, id.parse(getRouterParam(event, 'id')))
  return { ok: true }
})
