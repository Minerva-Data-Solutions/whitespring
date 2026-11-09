import { routes } from '../../../contracts/routes'
import { editUpdate } from '../../../services/updates'

export default defineApi(routes.editUpdate, ({ actor, params, body }) => editUpdate(actor!, params.id, body))
