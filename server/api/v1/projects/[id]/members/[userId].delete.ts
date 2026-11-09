import { routes } from '../../../../../contracts/routes'
import { setProjectMember } from '../../../../../services/projects'

export default defineApi(routes.removeProjectMember, async ({ actor, params }) => {
  await setProjectMember(actor!, params.id, params.userId, false)
  return { ok: true }
})
