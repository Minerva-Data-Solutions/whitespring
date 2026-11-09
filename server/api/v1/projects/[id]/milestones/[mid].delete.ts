import { routes } from '../../../../../contracts/routes'
import { deleteMilestone } from '../../../../../services/projects'

export default defineApi(routes.deleteMilestone, async ({ actor, params }) => {
  await deleteMilestone(actor!, params.id, params.mid)
  return { ok: true }
})
