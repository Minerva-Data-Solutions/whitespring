import { routes } from '../../contracts/routes'
import { getLegal } from '../../services/settings'

export default defineApi(routes.legal, () => getLegal())
