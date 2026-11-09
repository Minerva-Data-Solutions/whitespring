import { routes } from '../../../contracts/routes'
import { updateEntry } from '../../../services/time'

export default defineApi(routes.updateEntry, ({ actor, params, body }) => updateEntry(actor!, params.id, body))
