import { routes } from '../../../contracts/routes'
import { createEntry } from '../../../services/time'

export default defineApi(routes.createEntry, ({ actor, body }) => createEntry(actor!, body))
