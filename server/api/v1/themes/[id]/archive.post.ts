import { routes } from '../../../../contracts/routes'
import { archiveTheme } from '../../../../services/themes/themes'

export default defineApi(routes.archiveTheme, ({ actor, params }) => archiveTheme(actor!, params.id))
