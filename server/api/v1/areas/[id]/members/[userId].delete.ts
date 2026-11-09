import { routes } from '../../../../../contracts/routes'
import { setAreaMember } from '../../../../../services/areas'

export default defineApi(routes.removeAreaMember, async ({ actor, params }) => {
  await setAreaMember(actor!, params.id, params.userId, false)
  return { ok: true }
})
