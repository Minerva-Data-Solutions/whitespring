import { routes } from '../../../contracts/routes'
import { listThemes } from '../../../services/themes/themes'

export default defineApi(routes.listThemes, ({ actor, query }) => listThemes(actor!, query))
