import { routes } from '../../../contracts/routes'
import { saveLegalEntity } from '../../../services/settings'

export default defineApi(routes.createLegalEntity, ({ actor, body }) => saveLegalEntity(actor!, body))
