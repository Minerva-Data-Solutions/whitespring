import { routes } from '../../../contracts/routes'
import { suggestDescription } from '../../../services/description-suggestions'

export default defineApi(routes.suggestDescription, ({ actor, body, key }) => suggestDescription(actor!, body, key))
