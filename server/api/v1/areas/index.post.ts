import { z } from 'zod'
import { createArea } from '../../../services/areas'

const Body = z.object({ name: text(), visibility: z.enum(['members', 'all_internal']).default('members') })
export default defineActorHandler(async (event, actor) => createArea(actor, await readValidatedBody(event, Body.parse)))
