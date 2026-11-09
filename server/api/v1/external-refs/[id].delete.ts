import { routes } from '../../../contracts/routes'
import { removeExternalRef } from '../../../services/projects'

export default defineApi(routes.removeExternalRef, async ({ actor, params }) => {
  await removeExternalRef(actor!, params.id)
  return { ok: true }
})
