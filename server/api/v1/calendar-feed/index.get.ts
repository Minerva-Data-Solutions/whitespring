import { routes } from '../../../contracts/routes'
import { feedStatus } from '../../../services/calendar'

export default defineApi(routes.feedStatus, ({ actor }) => feedStatus(actor!))
