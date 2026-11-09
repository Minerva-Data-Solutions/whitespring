import { routes } from '../../../../../contracts/routes'
import { deleteContact } from '../../../../../services/clients'

export default defineApi(routes.deleteContact, async ({ actor, params }) => {
  await deleteContact(actor!, params.id, params.contactId)
  return { ok: true }
})
