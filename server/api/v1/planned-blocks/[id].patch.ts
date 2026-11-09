import { updateBlock } from '../../../services/planning'

const Body = BlockBody.partial().extend(version.shape)
export default defineActorHandler(async (event, actor) => {
  const { version: v, ...patch } = await readValidatedBody(event, Body.parse)
  return updateBlock(actor, id.parse(getRouterParam(event, 'id')), v, patch)
})
