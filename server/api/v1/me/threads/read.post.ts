import { routes } from '../../../../contracts/routes'
import { markThreadRead } from '../../../../services/agent-threads'

export default defineApi(routes.markThreadRead, ({ actor, body }) => markThreadRead(actor!, body))
