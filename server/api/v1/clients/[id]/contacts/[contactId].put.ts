import { routes } from '../../../../../contracts/routes'
import { saveContact } from '../../../../../services/clients'

export default defineApi(routes.updateContact, ({ actor, params, body }) => saveContact(actor!, params.id, body, params.contactId))
