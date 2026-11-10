import { routes } from '../../../contracts/routes'
import { createThread } from '../../../services/agent-threads'

export default defineApi(routes.createThread, ({ actor, body, key }) => createThread(actor!, body, key))
