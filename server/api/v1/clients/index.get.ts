import { z } from 'zod'
import { listClients } from '../../../services/clients'

const Q = z.object({ q: z.string().max(100).optional(), status: z.enum(['active', 'inactive']).optional() })
export default defineActorHandler(async (event, actor) => listClients(actor, await getValidatedQuery(event, Q.parse)))
