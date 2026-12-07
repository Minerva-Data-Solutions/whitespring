import { routes } from '../../../contracts/routes'
import { deleteBlock } from '../../../services/planning'

export default defineApi(routes.deleteBlock, async ({ actor, params, query }) => {
  await deleteBlock(actor!, params.id, query.version)
  return { ok: true }
})
