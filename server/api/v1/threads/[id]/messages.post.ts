import { routes } from '../../../../contracts/routes'
import { postMessage } from '../../../../services/agent-threads'

export default defineApi(routes.postThreadMessage, ({ actor, params, body, key }) => postMessage(actor!, params.id, body, key))
