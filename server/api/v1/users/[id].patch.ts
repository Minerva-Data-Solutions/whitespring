import { routes } from '../../../contracts/routes'
import { updateUser } from '../../../services/users'

export default defineApi(routes.updateUser, async ({ actor, params, body }) => {
  await updateUser(actor!, params.id, body)
  return { ok: true }
})
