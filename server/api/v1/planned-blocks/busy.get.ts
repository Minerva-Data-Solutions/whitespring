import { routes } from '../../../contracts/routes'
import { listBusy } from '../../../services/calendar-sync/busy'

export default defineApi(routes.listBusy, ({ actor, query }) => listBusy(actor!, { userId: query.userId, from: new Date(query.from), to: new Date(query.to) }))
