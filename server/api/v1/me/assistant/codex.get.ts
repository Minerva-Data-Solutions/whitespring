import { routes } from '../../../../contracts/routes'
import { codexStatus } from '../../../../services/assistant/codex'

export default defineApi(routes.getMyCodex, ({ actor }) => codexStatus(actor!))
