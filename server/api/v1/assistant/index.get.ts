import { routes } from '../../../contracts/routes'
import { assistantStatus } from '../../../services/assistant/settings'

export default defineApi(routes.assistantStatus, ({ actor }) => assistantStatus(actor!))
