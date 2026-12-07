import { routes } from '../../../contracts/routes'
import { createTheme } from '../../../services/themes/themes'

export default defineApi(routes.createTheme, ({ actor, body, key }) => createTheme(actor!, body, key))
