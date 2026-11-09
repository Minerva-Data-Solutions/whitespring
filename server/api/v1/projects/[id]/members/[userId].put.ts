import { routes } from '../../../../../contracts/routes'
import { setProjectMember } from '../../../../../services/projects'

export default defineApi(routes.addProjectMember, async ({ actor, params }) => {
  await setProjectMember(actor!, params.id, params.userId, true)
  return { ok: true }
})
