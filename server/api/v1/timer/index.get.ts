import { routes } from '../../../contracts/routes'
import { getTimer } from '../../../services/time'

export default defineApi(routes.getTimer, ({ actor }) => getTimer(actor!))
