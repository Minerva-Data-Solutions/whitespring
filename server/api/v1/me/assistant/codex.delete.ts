import { routes } from '../../../../contracts/routes'
import { disconnectCodex } from '../../../../services/assistant/codex'

export default defineApi(routes.disconnectMyCodex, ({ actor }) => disconnectCodex(actor!))
