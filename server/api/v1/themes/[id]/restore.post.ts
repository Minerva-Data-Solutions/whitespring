import { routes } from '../../../../contracts/routes'
import { restoreTheme } from '../../../../services/themes/themes'

export default defineApi(routes.restoreTheme, ({ actor, params }) => restoreTheme(actor!, params.id))
