import { routes } from '../../../../contracts/routes'
import { connectCodex } from '../../../../services/assistant/codex'

export default defineApi(routes.connectMyCodex, ({ actor, body }) => connectCodex(actor!, body))
