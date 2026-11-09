import { routes } from '../../../contracts/routes'
import { deleteBlock } from '../../../services/planning'

export default defineApi(routes.deleteBlock, async ({ actor, params }) => {
  await deleteBlock(actor!, params.id)
  return { ok: true }
})
