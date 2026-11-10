import { routes } from '../../../../contracts/routes'
import { archiveThread } from '../../../../services/agent-threads'

export default defineApi(routes.archiveThread, ({ actor, params, body }) => archiveThread(actor!, params.id, body))
