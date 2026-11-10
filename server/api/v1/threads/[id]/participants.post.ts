import { routes } from '../../../../contracts/routes'
import { addParticipant } from '../../../../services/agent-threads'

export default defineApi(routes.addThreadParticipant, ({ actor, params, body }) => addParticipant(actor!, params.id, body))
