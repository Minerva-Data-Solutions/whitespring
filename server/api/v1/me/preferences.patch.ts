import { routes } from '../../../contracts/routes'
import { updateMyPreferences } from '../../../services/users'

export default defineApi(routes.updateMyPreferences, ({ actor, body }) => updateMyPreferences(actor!, body))
