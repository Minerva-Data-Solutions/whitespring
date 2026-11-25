import { routes } from '../../../contracts/routes'
import { acceptNotice } from '../../../services/assistant/settings'

export default defineApi(routes.acceptAssistantNotice, ({ actor }) => acceptNotice(actor!))
