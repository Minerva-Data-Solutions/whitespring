import { z } from 'zod'
import { updateArea } from '../../../services/areas'

const Body = z.object({ name: text(), visibility: z.enum(['members', 'all_internal']), archived: z.boolean() }).partial()
export default defineActorHandler(async (event, actor) =>
  updateArea(actor, id.parse(getRouterParam(event, 'id')), await readValidatedBody(event, Body.parse)))
