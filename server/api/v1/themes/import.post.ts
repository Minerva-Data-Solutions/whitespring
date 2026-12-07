import { routes } from '../../../contracts/routes'
import { importTheme } from '../../../services/themes/themes'

export default defineApi(routes.importTheme, ({ actor, body, key }) => importTheme(actor!, body, key))
