import { routes } from '../../../contracts/routes'
import { updateTheme } from '../../../services/themes/themes'

export default defineApi(routes.updateTheme, ({ actor, params, body }) => updateTheme(actor!, params.id, body))
