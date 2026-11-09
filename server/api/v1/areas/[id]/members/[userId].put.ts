import { routes } from '../../../../../contracts/routes'
import { setAreaMember } from '../../../../../services/areas'

export default defineApi(routes.addAreaMember, async ({ actor, params }) => {
  await setAreaMember(actor!, params.id, params.userId, true)
  return { ok: true }
})
