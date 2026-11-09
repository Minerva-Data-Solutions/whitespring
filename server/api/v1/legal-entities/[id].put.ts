import { routes } from '../../../contracts/routes'
import { saveLegalEntity } from '../../../services/settings'

export default defineApi(routes.updateLegalEntity, ({ actor, params, body }) => saveLegalEntity(actor!, body, params.id))
